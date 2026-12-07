/**
 * The store copy must never trust the e2e test key: it rejects the fake recall list, and its bundle
 * contains neither this run's test key nor the local test address.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { PUBLIC_KEY } from '../src/recall-index/public-key';
import { updateIndex } from '../src/recall-index/updater';
import { INDEX_PORT, STORE_BUILD, TMP } from './global-setup';

const run = () => JSON.parse(readFileSync(join(TMP, 'run.json'), 'utf8')) as { publicKey: string };

const filesFetch = (async (url: string) => {
  const name = String(url).split('/').pop()!;
  return new Response(readFileSync(join(TMP, 'index', name)));
}) as typeof fetch;
const memStore = { load: async () => null, save: async () => undefined };

test('the real public key rejects the fake recall list', async () => {
  const result = await updateIndex({ fetch: filesFetch, store: memStore, publicKey: PUBLIC_KEY });
  expect(result).toMatchObject({ ok: false, error: 'signature check failed' });
});

test('the run key accepts it (so the check above is meaningful)', async () => {
  const result = await updateIndex({
    fetch: filesFetch,
    store: memStore,
    publicKey: run().publicKey,
  });
  expect(result).toMatchObject({ ok: true, updated: true });
});

test('the store build contains no test key or test address', () => {
  const js = readdirSync(STORE_BUILD, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.js'))
    .map((f) => readFileSync(join(STORE_BUILD, f), 'utf8'))
    .join('\n');
  expect(js.length).toBeGreaterThan(1000);
  expect(js).toContain(PUBLIC_KEY);
  expect(js).not.toContain(run().publicKey);
  expect(js).not.toContain(`127.0.0.1:${INDEX_PORT}`);
  expect(js).not.toContain('WXT_E2E');
});
