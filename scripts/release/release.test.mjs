import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { checkPreviewApi, completedBuild } from './apk.mjs';
import { promote, releaseFiles } from './publish.mjs';

const commit = '2'.repeat(40);
const previous = '1'.repeat(40);
const id = '2464c1a7-a9f4-400f-9c08-9234e3c2dad3';
const pkg = 'pk.byoo.mobile';
const tag = 'byoo-latest';
const info = { commit, versionName: '1.5.2', easBuildId: id, sha256: 'b'.repeat(64), runUrl: 'https://example.org/run' };
const files = ['Byoo-latest.apk', 'Byoo-latest.apk.sha256', 'build-info.json'].map((name, index) => ({
  name, size: 8 + index, digest: 'sha256:' + String(index).repeat(64)
}));

test('requires a configured HTTPS backend before starting a cloud preview', () => {
  checkPreviewApi('https://api.example.org/v1/');
  for (const value of [undefined, '', 'http://10.0.2.2:4000', 'https://user:pass@example.org', 'https://api.example.org?token=value']) {
    assert.throws(() => checkPreviewApi(value), /EXPO_PUBLIC_API_URL/);
  }
});

test('selects only the finished Android preview submitted for this commit and project', () => {
  const build = { id, status: 'FINISHED', platform: 'ANDROID', buildProfile: 'preview', appIdentifier: pkg,
    app: { id }, distribution: 'INTERNAL', gitCommitHash: commit };
  assert.equal(completedBuild([build], id, commit), id);
  for (const change of [{ status: 'ERRORED' }, { buildProfile: 'production' }, { gitCommitHash: previous }, { app: { id: previous } }, { id: 'other' }]) {
    assert.throws(() => completedBuild([{ ...build, ...change }], id, commit));
  }
  assert.throws(() => completedBuild([build, build], id, commit));
});

test('refuses altered workflow artifacts, incorrect commit, and debug provenance', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'byoo-release-test-'));
  const [file] = files;
  const bytes = Buffer.from('example artifact input');
  const digest = createHash('sha256').update(bytes).digest('hex');
  const data = { ...info, sha256: digest, sizeBytes: bytes.length, packageName: pkg, ref: 'main', file: file.name, profile: 'preview' };
  await writeFile(join(dir, file.name), bytes);
  await writeFile(join(dir, file.name + '.sha256'), digest + '  ' + file.name + '\n');
  const metadata = join(dir, 'build-info.json');
  async function writeManifest(record) {
    const json = JSON.stringify(record);
    await writeFile(metadata, json);
    const hash = createHash('sha256').update(json).digest('hex');
    await writeFile(join(dir, 'SHA256SUMS.txt'), `${digest}  ${file.name}\n${hash}  build-info.json\n`);
  }
  await writeManifest(data);
  assert.equal((await releaseFiles(dir, tag, commit)).files.length, 4);
  await assert.rejects(releaseFiles(dir, tag, previous));
  await writeManifest({ ...data, versionName: 'unknown' });
  await assert.rejects(releaseFiles(dir, tag, commit), /Invalid release version/);
  await writeFile(metadata, JSON.stringify({ ...data, profile: 'gradle-debug' }));
  await assert.rejects(releaseFiles(dir, tag, commit));
  const standalone = { ...data, profile: 'gradle-standalone', easBuildId: null, embeddedBundle: 'Hermes',
    architectures: ['arm64-v8a', 'x86_64'], signing: 'Android debug certificate', apiOrigin: 'https://api.example.org' };
  await writeManifest({ ...standalone, architectures: ['arm64-v8a'] });
  await assert.rejects(releaseFiles(dir, tag, commit));
  await writeManifest(standalone);
  assert.equal((await releaseFiles(dir, tag, commit)).info.profile, 'gradle-standalone');
  await assert.rejects(releaseFiles(dir, 'v1.0.0', commit));
  await writeManifest(data);
  await writeFile(join(dir, file.name), 'different bytes');
  await assert.rejects(releaseFiles(dir, tag, commit));
});

function remote({ draft = false, sha = previous, initial = files, fail = () => false } = {}) {
  let counter = 0;
  const store = new Map();
  const release = { id: 17, draft };
  const trace = [];
  function record(operation, name) {
    trace.push(operation + ':' + name);
    if (fail(operation, name)) throw new Error('Injected failure');
  }
  function add(file) {
    const asset = { id: ++counter, ...file, state: 'uploaded' };
    assert.ok(![...store.values()].some(a => a.name === file.name), 'Duplicate GitHub asset');
    store.set(asset.id, asset);
    return { ...asset };
  }
  for (const file of initial) add({ ...file, digest: 'sha256:' + 'f'.repeat(64) });
  return {
    trace, release,
    tagCommit: async () => sha,
    compare: async (a, b) => a < b ? 'ahead' : 'behind',
    find: async () => release,
    assets: async () => [...store.values()].map(asset => ({ ...asset })),
    async upload(_, file, name) { record('upload', name); return add({ ...file, name }); },
    async rename(id, name) {
      record('rename', name);
      assert.ok(![...store.values()].some(a => a.name === name));
      store.get(id).name = name;
    },
    async edit(_, changes) { record('edit', 'release'); Object.assign(release, changes); sha ??= changes.target_commitish; },
    async remove(id) { record('remove', store.get(id).name); store.delete(id); },
    async moveTag(_, commit) { record('tag', commit); sha = commit; }
  };
}

test('stages all three files before changing names, verifies promotion and skips an older workflow', async () => {
  const gh = remote();
  await promote(gh, tag, info, files);
  assert.deepEqual(gh.trace.slice(0, 3).map(t => t.split(':')[0]), ['upload', 'upload', 'upload']);
  assert.equal(await gh.tagCommit(tag), commit);
  assert.deepEqual((await gh.assets()).map(a => a.name), files.map(f => f.name));
  assert.equal(gh.release.prerelease, false);
  assert.equal(gh.release.make_latest, 'true');
  assert.equal(gh.release.name, 'Byoo Android v1.5.2');
  const writes = gh.trace.length;
  await promote(gh, tag, { ...info, commit: previous }, files);
  assert.equal(gh.trace.length, writes);
});

test('failed upload, rename or publication preserves previous canonical files and tag', async () => {
  for (const operation of ['upload', 'rename', 'edit']) {
    let fired = false;
    const gh = remote({ fail: (op, name) => {
      if (op === operation && !fired && (op === 'edit' || name.endsWith('build-info.json') && !name.startsWith('prior-'))) {
        fired = true;
        return true;
      }
      return false;
    } });
    await assert.rejects(promote(gh, tag, info, files), /Injected failure/);
    const assets = await gh.assets();
    assert.ok(files.every(file => assets.find(a => a.name === file.name)?.digest === 'sha256:' + 'f'.repeat(64)));
    assert.equal(await gh.tagCommit(tag), previous);
    await promote(gh, tag, info, files);
    assert.equal(await gh.tagCommit(tag), commit);
    assert.equal((await gh.assets()).length, 3);
  }
});

test('a published version refuses any replacement and permits an identical retry', async () => {
  const gh = remote({ sha: commit });
  await assert.rejects(promote(gh, 'v1.0.0', info, files), /already published/);
  assert.equal(gh.trace.length, 0);
  const first = remote({ sha: commit, draft: true, initial: [] });
  await promote(first, 'v1.0.0', info, files);
  assert.equal(first.release.make_latest, 'false');
  const writes = first.trace.length;
  await promote(first, 'v1.0.0', info, files);
  assert.equal(first.trace.length, writes);
});
