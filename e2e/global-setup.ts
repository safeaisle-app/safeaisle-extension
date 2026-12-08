/**
 * Runs once before the e2e tests:
 * 1. makes a throwaway Ed25519 key pair (in memory, this run only) and signs a fake recall list;
 * 2. builds the e2e copy of the extension (`--mode e2e`) that trusts that key and reads the list
 *    from http://127.0.0.1:5199, plus the normal store copy for e2e/store-build.spec.ts;
 * 3. serves the list on 127.0.0.1:5199 until the tests finish.
 */
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { generateKeyPair, signIndex } from '../src/recall-index/signature';
import { fakeIndex } from './recalls';

export const ROOT = join(import.meta.dirname, '..');
export const TMP = join(ROOT, 'e2e', '.tmp');
export const INDEX_PORT = 5199;
export const E2E_BUILD = join(ROOT, '.output', 'chrome-mv3-e2e');
export const STORE_BUILD = join(ROOT, '.output', 'chrome-mv3');

export default async function globalSetup() {
  mkdirSync(join(TMP, 'index'), { recursive: true });
  const { publicKey, privateKey } = await generateKeyPair();
  const bytes = new TextEncoder().encode(JSON.stringify(fakeIndex()));
  writeFileSync(join(TMP, 'index', 'recalls.json'), bytes);
  writeFileSync(join(TMP, 'index', 'recalls.json.sig'), await signIndex(bytes, privateKey));
  // The private key is never written anywhere; the public key is needed by store-build.spec.ts.
  writeFileSync(join(TMP, 'run.json'), JSON.stringify({ publicKey }));

  const build = (args: string, env: Record<string, string> = {}) =>
    execSync(`npx wxt build ${args}`, {
      cwd: ROOT,
      stdio: 'pipe',
      env: { ...process.env, ...env },
    });
  build('--mode e2e', {
    WXT_E2E_PUBLIC_KEY: publicKey,
    WXT_INDEX_BASE_URL: `http://127.0.0.1:${INDEX_PORT}`,
  });
  if (!process.env.E2E_SKIP_STORE_BUILD) build('');

  const server = createServer((req, res) => {
    const name = (req.url ?? '').replace(/^\/+/, '').split('?')[0];
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (name !== 'recalls.json' && name !== 'recalls.json.sig')
      return void res.writeHead(404).end();
    res.writeHead(200).end(readFileSync(join(TMP, 'index', name)));
  });
  await new Promise<void>((resolve) => server.listen(INDEX_PORT, '127.0.0.1', resolve));
  return () => new Promise<void>((resolve) => server.close(() => resolve()));
}
