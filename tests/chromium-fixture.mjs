import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { build } from 'esbuild';

export async function crateFixtureSource() {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('../utils/parity/crate-referral.js', import.meta.url))],
    bundle: true, format: 'iife', globalName: 'CrateFixture', write: false,
  });
  return outputFiles[0].text + '\nconst { crateItemURL, steamCrateSeries } = CrateFixture;';
}

export async function runFixture(fixture, filename = 'offers.html') {
  const folder = await mkdtemp(join(tmpdir(), 'pricedb-test-'));
  try {
    const browser = process.env.CHROMIUM_BIN ?? 'chromium';
    const page = join(folder, decodeURIComponent(filename));
    await mkdir(dirname(page), { recursive: true });
    await writeFile(page, fixture);
    const { stdout } = await promisify(execFile)(browser, [
      ...(process.env.CHROMIUM_NO_SANDBOX === '1' ? ['--no-sandbox'] : []),
      '--headless', '--host-resolver-rules=MAP * ~NOTFOUND', '--disable-gpu', '--disable-background-networking', '--no-first-run',
      `--user-data-dir=${join(folder, 'profile')}`, '--allow-file-access-from-files',
      '--virtual-time-budget=3000', '--dump-dom', pathToFileURL(page).href,
    ], { timeout: 45000 });
    const result = /data-result="([A-Za-z0-9+/=]+)"/.exec(stdout);
    assert.ok(result, 'the fixture did not report a result');
    return JSON.parse(Buffer.from(result[1], 'base64').toString());
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
