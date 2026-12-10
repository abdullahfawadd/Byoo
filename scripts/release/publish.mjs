import assert from 'node:assert/strict';
import { openAsBlob } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkPreviewApi, sha256, versionTag } from './apk.mjs';

export async function releaseFiles(dir, tag, commit) {
  assert.ok(versionTag.test(tag) || tag === 'byoo-latest', 'Invalid release tag');
  const file = tag === 'byoo-latest' ? 'Byoo-latest.apk' : `Byoo-${tag}.apk`;
  const info = JSON.parse(await readFile(join(dir, 'build-info.json'), 'utf8'));
  if (info.profile === 'gradle-standalone') {
    assert.equal(tag, 'byoo-latest', 'Versioned EAS releases require the preview profile');
    assert.equal(info.signing, 'Android debug certificate');
    assert.equal(info.embeddedBundle, 'Hermes');
    assert.deepEqual(info.architectures, ['arm64-v8a', 'x86_64']);
    assert.equal(info.easBuildId, null);
    checkPreviewApi(info.apiOrigin);
  } else {
    assert.equal(info.profile, 'preview');
    assert.match(info.easBuildId, /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i);
  }
  assert.equal(info.packageName, 'pk.byoo.mobile');
  assert.ok(versionTag.test('v' + info.versionName), 'Invalid release version');
  assert.equal(info.commit, commit);
  assert.equal(info.ref, tag === 'byoo-latest' ? 'main' : tag);
  assert.equal(info.file, file);
  const files = [];
  for (const name of [file, file + '.sha256', 'build-info.json', 'SHA256SUMS.txt']) {
    const path = join(dir, name);
    files.push({ name, path, size: (await stat(path)).size, digest: 'sha256:' + await sha256(path) });
  }
  assert.equal(files[0].digest, 'sha256:' + info.sha256);
  assert.equal(files[0].size, info.sizeBytes);
  assert.equal(await readFile(files[1].path, 'utf8'), `${info.sha256}  ${file}\n`);
  assert.equal(await readFile(files[3].path, 'utf8'), `${info.sha256}  ${file}\n${files[2].digest.slice(7)}  build-info.json\n`);
  return { info, files };
}

function github(env) {
  const endpoint = env.GITHUB_API_URL + '/repos/' + env.GITHUB_REPOSITORY;
  async function request(url, method = 'GET', body, type = 'application/json', missingOk = false) {
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: 'Bearer ' + env.GH_TOKEN, Accept: 'application/vnd.github+json',
        'Content-Type': type, 'X-GitHub-Api-Version': '2022-11-28'
      },
      body: body instanceof Blob || body === undefined ? body : JSON.stringify(body)
    });
    if (missingOk && response.status === 404) return null;
    if (!response.ok) throw new Error(`${method} ${new URL(url).pathname} returned ${response.status}: ${(await response.text()).slice(0, 700)}`);
    return response.status === 204 ? null : response.json();
  }
  const api = (path, ...args) => request(endpoint + path, ...args);
  async function* pages(path) {
    for (let page = 1; ; page++) {
      const items = await api(path + '?per_page=100&page=' + page);
      yield* items;
      if (items.length < 100) break;
    }
  }
  return {
    async find(tag) {
      const released = await api('/releases/tags/' + tag, 'GET', undefined, undefined, true);
      if (released) return released;
      // The tag endpoint can omit drafts. Recover an interrupted first publication.
      for await (const release of pages('/releases')) if (release.tag_name === tag) return release;
      return null;
    },
    async tagCommit(tag) {
      const ref = await api('/git/ref/tags/' + tag, 'GET', undefined, undefined, true);
      if (!ref) return null;
      let obj = ref.object;
      while (obj.type === 'tag') obj = (await api('/git/tags/' + obj.sha)).object;
      assert.equal(obj.type, 'commit');
      return obj.sha;
    },
    compare: async (base, head) => (await api(`/compare/${base}...${head}`)).status,
    create: (tag_name, target_commitish) => api('/releases', 'POST', { tag_name, target_commitish, draft: true }),
    edit: (id, fields) => api('/releases/' + id, 'PATCH', fields),
    async assets(id) {
      const assets = [];
      for await (const asset of pages(`/releases/${id}/assets`)) assets.push(asset);
      return assets;
    },
    async upload(release, file, name) {
      const url = new URL(release.upload_url.split('{')[0]);
      url.searchParams.set('name', name);
      return request(url, 'POST', await openAsBlob(file.path), 'application/octet-stream');
    },
    rename: (id, name) => api('/releases/assets/' + id, 'PATCH', { name }),
    remove: id => api('/releases/assets/' + id, 'DELETE'),
    moveTag: (tag, sha) => api('/git/refs/tags/' + tag, 'PATCH', { sha, force: true })
  };
}

const matches = (asset, file) => asset?.state === 'uploaded' && asset.size === file.size && asset.digest === file.digest;

// Upload and check every byte before any stable name changes. Keep each previous
// asset on GitHub until the release and tag update have both succeeded.
export async function promote(gh, tag, info, files) {
  const rolling = tag === 'byoo-latest';
  const originalSha = await gh.tagCommit(tag);
  if (!rolling) assert.equal(originalSha, info.commit, 'Version tag must still point to the workflow commit');
  if (rolling && originalSha && originalSha !== info.commit) {
    const status = await gh.compare(originalSha, info.commit);
    if (status === 'behind') { console.log('A newer rolling build has already been published.'); return; }
    assert.equal(status, 'ahead', 'Rolling commits must advance along main');
  }
  const release = await gh.find(tag) ?? await gh.create(tag, info.commit);
  const existing = await gh.assets(release.id);
  const current = name => existing.find(asset => asset.name === name);
  if (!rolling && !release.draft) {
    assert.ok(files.every(file => matches(current(file.name), file)), 'Version is already published with different bytes. Create a new version tag.');
    return;
  }
  if (release.immutable) throw new Error('This GitHub release is immutable and cannot accept a rolling update.');
  const stages = [];
  for (const file of files) {
    if (matches(current(file.name), file)) continue;
    const stagedName = `staged-${file.digest.slice(7)}-${file.name}`;
    let staged = current(stagedName);
    if (staged && !matches(staged, file)) { await gh.remove(staged.id); staged = null; }
    staged ??= await gh.upload(release, file, stagedName);
    assert.ok(matches(staged, file), 'GitHub did not confirm the expected digest and size for ' + file.name);
    stages.push({ file, staged, stagedName, old: current(file.name) });
  }
  const rollback = [];
  try {
    for (const { file, staged, stagedName, old } of stages) {
      if (old) {
        await gh.rename(old.id, `prior-${old.id}-${file.name}`);
        rollback.push(() => gh.rename(old.id, file.name));
      }
      await gh.rename(staged.id, file.name);
      rollback.push(() => gh.rename(staged.id, stagedName));
    }
    const assets = await gh.assets(release.id);
    assert.ok(files.every(f => matches(assets.find(a => a.name === f.name), f)), 'Published asset verification failed');
    if (rolling && originalSha && originalSha !== info.commit) {
      await gh.moveTag(tag, info.commit);
      rollback.push(() => gh.moveTag(tag, originalSha));
    }
    const buildDescription = info.profile === 'gradle-standalone'
      ? `Standalone demonstration for Android 10+ (ARM64 and x86_64). Signed with the Android debug certificate. Connects to ${info.apiOrigin} automatically. Payments and fulfillment are simulated.`
      : `EAS build \`${info.easBuildId}\`.`;
    await gh.edit(release.id, {
      draft: false, prerelease: false, make_latest: rolling ? 'true' : 'false',
      target_commitish: info.commit, name: rolling ? 'Byoo Android v' + info.versionName : 'Byoo ' + tag,
      body: `[Download the Android APK](https://github.com/abdullahfawadd/Byoo/releases/download/${tag}/${info.file})\n\n${buildDescription}\n\nCommit \`${info.commit}\`\n\nAPK SHA-256 \`${info.sha256}\`\n\n[Build run](${info.runUrl})`
    });
  } catch (error) {
    for (const undo of rollback.reverse()) {
      try { await undo(); } catch (e) { console.error('Release recovery:', e.message); }
    }
    throw error;
  }
  assert.equal(await gh.tagCommit(tag), info.commit, 'Published Git tag does not match the verified build');
  for (const asset of await gh.assets(release.id)) {
    if (/^(?:prior-\d+|staged-[a-f\d]{64})-(?:Byoo-[\w.-]+\.apk(?:\.sha256)?|build-info\.json|SHA256SUMS\.txt)$/.test(asset.name)) await gh.remove(asset.id);
  }
  console.log(`Published ${tag} at ${info.commit}`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [, , tag, directory] = process.argv;
  const { info, files } = await releaseFiles(directory, tag, process.env.GITHUB_SHA);
  await promote(github(process.env), tag, info, files);
}
