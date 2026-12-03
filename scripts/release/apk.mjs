import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
export const versionTag = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function checkPreviewApi(value) {
  assert.ok(URL.canParse(value), 'Set EXPO_PUBLIC_API_URL in the EAS preview environment.');
  const url = new URL(value);
  assert.ok(url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash,
    'EXPO_PUBLIC_API_URL must be an HTTPS API base URL without credentials, a query, or a fragment.');
  assert.match(url.pathname, /^(?:\/v1)?\/*$/, 'EXPO_PUBLIC_API_URL must end at the origin or /v1.');
  assert.match(url.hostname, /^(?:[\da-z](?:[\da-z-]*[\da-z])?\.)+[a-z][\da-z-]*$/i, 'EXPO_PUBLIC_API_URL must use a hosted DNS name.');
  assert.ok(!/\.(?:test|invalid|local|localhost)$/i.test(url.hostname), 'EXPO_PUBLIC_API_URL must use a public HTTPS origin.');
  return `${url.origin}/v1`;
}

export async function checkHostedApi(value) {
  const base = checkPreviewApi(value);
  const json = async (path) => {
    const response = await fetch(base + path, { redirect: 'error', signal: AbortSignal.timeout(42500) });
    assert.ok(response.ok, `Hosted Byoo ${path} returned HTTP ${response.status}.`);
    return response.json();
  };
  let health;
  for (let attempt = 0; ; attempt++) {
    try {
      health = await json('/health');
      break;
    } catch (error) {
      if (attempt >= 2) throw error;
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  assert.equal(health.service, 'byoo-api');
  const [ready, products] = await Promise.all([json('/health/ready'), json('/catalog/products')]);
  assert.equal(ready.status, 'ready');
  assert.equal(ready.database, 'up');
  assert.equal(ready.redis, 'up');
  assert.ok(Array.isArray(products) && products.length > 0, 'Hosted Byoo catalog has no products.');
  return base;
}

export function completedBuild(result, project, commit) {
  assert.ok(Array.isArray(result) && result.length === 1, 'Expected one EAS build result');
  const [build] = result;
  assert.match(build.id, uuid);
  assert.equal(build.status, 'FINISHED');
  assert.equal(build.platform, 'ANDROID');
  assert.equal(build.distribution, 'INTERNAL');
  assert.equal(build.buildProfile, 'preview');
  assert.equal(build.app.id, project);
  assert.equal(build.gitCommitHash, commit);
  assert.equal(build.appIdentifier, 'pk.byoo.mobile');
  return build.id;
}

export async function sha256(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

function run(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed (${result.status}): ${result.stderr || result.stdout}`);
  return result.stdout;
}

export async function inspectApk(path) {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  assert.ok(sdk, 'Set ANDROID_HOME to an SDK with Android build tools');
  const base = join(sdk, 'build-tools');
  const versions = (await readdir(base)).filter(v => /^\d+\.\d+\.\d+$/.test(v));
  versions.sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  assert.ok(versions.length, 'Android SDK build tools are missing');
  const directory = join(base, versions[0]);
  const aapt = join(directory, process.platform === 'win32' ? 'aapt.exe' : 'aapt');
  const listing = run(aapt, ['list', path]);
  assert.match(listing, /^AndroidManifest\.xml\r?$/m);
  assert.match(listing, /^classes\d*\.dex\r?$/m);
  const aapt2 = join(directory, process.platform === 'win32' ? 'aapt2.exe' : 'aapt2');
  const badging = run(aapt2, ['dump', 'badging', path]);
  const pkg = badging.split(/\r?\n/).find(line => line.startsWith('package:'));
  assert.ok(pkg, 'APK has no package metadata');
  assert.match(pkg, /\bname='pk\.byoo\.mobile'/);
  assert.match(badging, /^launchable-activity:/m);
  const versionCode = Number(pkg.match(/\bversionCode='(\d+)'/)?.[1]);
  const versionName = pkg.match(/\bversionName='([^']+)'/)?.[1];
  assert.ok(Number.isSafeInteger(versionCode) && versionCode > 0 && versionName, 'Invalid APK version');
  const verifier = fileURLToPath(new URL('./VerifyApkSignature.java', import.meta.url));
  const signature = run('java', ['--class-path', join(directory, 'lib', 'apksigner.jar'), verifier, path]).trim();
  assert.match(signature, /^[\da-f]{64}$/, 'APK verifier returned an invalid certificate digest');
  const architectures = [...new Set([...listing.matchAll(/^lib\/([^/]+)\/[^/\r\n]+\.so\r?$/gm)].map(match => match[1]))].sort();
  return { packageName: 'pk.byoo.mobile', versionName, versionCode, signingCertificateSha256: signature, architectures };
}

async function verify(source, destination, env) {
  const { BUILD_MODE: mode, GITHUB_REF_NAME: ref, GITHUB_SHA: commit } = env;
  assert.ok(['eas-preview', 'gradle-standalone', 'gradle-debug'].includes(mode), 'Unknown build mode');
  assert.match(commit, /^[a-f\d]{40}$/);
  if (mode === 'eas-preview') assert.match(env.EAS_BUILD_ID, uuid);
  const metadata = await inspectApk(source);
  if (mode === 'gradle-standalone') {
    assert.equal(metadata.signingCertificateSha256, env.EXPECTED_CERT_SHA256, 'Unexpected demonstration APK signer');
  }
  const file = mode === 'gradle-debug' ? 'Byoo-debug.apk' : versionTag.test(ref) ? `Byoo-${ref}.apk` : 'Byoo-latest.apk';
  await mkdir(destination, { recursive: true });
  const target = join(destination, file);
  await copyFile(source, target);
  const digest = await sha256(target);
  const info = {
    file, sha256: digest, sizeBytes: (await stat(target)).size, ...metadata,
    profile: mode === 'eas-preview' ? 'preview' : mode,
    ...(mode === 'gradle-standalone' ? {
      signing: 'Android debug certificate', embeddedBundle: 'Hermes',
      apiOrigin: new URL(checkPreviewApi(env.EXPO_PUBLIC_API_URL)).origin,
    } : {}),
    easBuildId: env.EAS_BUILD_ID ?? null, commit, ref,
    runUrl: `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`,
    runAttempt: Number(env.GITHUB_RUN_ATTEMPT), verifiedAt: new Date().toISOString()
  };
  await writeFile(join(destination, file + '.sha256'), `${digest}  ${file}\n`);
  await writeFile(join(destination, 'build-info.json'), JSON.stringify(info, null, 2) + '\n');
  const infoDigest = await sha256(join(destination, 'build-info.json'));
  await writeFile(join(destination, 'SHA256SUMS.txt'), `${digest}  ${file}\n${infoDigest}  build-info.json\n`);
  console.log(`Verified ${file} (${metadata.packageName}, ${metadata.versionName}, SHA-256 ${digest})`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [, , command, path, output] = process.argv;
  if (command === 'preview-config') {
    checkPreviewApi(process.env.EXPO_PUBLIC_API_URL);
  } else if (command === 'hosted-api') {
    const base = await checkHostedApi(process.env.EXPO_PUBLIC_API_URL);
    console.log(`Verified deployed Byoo health, PostGIS, queue and catalog at ${base}`);
  } else if (command === 'build-id') {
    console.log(completedBuild(JSON.parse(await readFile(path, 'utf8')), process.env.EAS_PROJECT_ID, process.env.GITHUB_SHA));
  } else if (command === 'verify') {
    await verify(path, output, process.env);
  } else throw new Error('Usage: apk.mjs preview-config | build-id EAS_JSON | verify APK OUTPUT_DIR');
}
