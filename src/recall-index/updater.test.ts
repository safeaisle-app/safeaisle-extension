import { describe, expect, it } from 'vitest';
import type { RecallIndex } from './format';
import { generateKeyPair, signIndex } from './signature';
import { updateIndex, type IndexStore } from './updater';

const index = (generatedAt: string, count = 1): RecallIndex => ({
  format: 1,
  generatedAt,
  source: 'CPSC',
  count,
  recalls: Array.from({ length: count }, (_, i) => ({
    id: String(i),
    date: '2025-01-01',
    title: 't',
    url: 'https://cpsc.gov/x',
    brands: [],
    products: [],
    models: [],
    upcs: [],
    hazard: '',
    remedy: '',
  })),
});

const memStore = (initial: RecallIndex | null = null) => {
  let value = initial;
  const store: IndexStore = { load: async () => value, save: async (i) => void (value = i) };
  return { store, get: () => value };
};

async function serve(body: string, sig: string, status = 200): Promise<typeof fetch> {
  return (async (url: string | URL | Request) =>
    new Response(String(url).endsWith('.sig') ? sig : body, { status })) as typeof fetch;
}

describe('updateIndex', async () => {
  const keys = await generateKeyPair();
  const body = JSON.stringify(index('2026-12-06T00:00:00Z'));
  const sig = await signIndex(new TextEncoder().encode(body), keys.privateKey);

  it('stores a correctly signed newer index', async () => {
    const s = memStore();
    const r = await updateIndex({
      fetch: await serve(body, sig),
      store: s.store,
      publicKey: keys.publicKey,
    });
    expect(r).toMatchObject({ ok: true, updated: true, count: 1 });
    expect(s.get()?.generatedAt).toBe('2026-12-06T00:00:00Z');
  });

  it('keeps the old index when the signature is wrong', async () => {
    const s = memStore(index('2026-12-01T00:00:00Z', 2));
    const tampered = body.replace('"t"', '"x"');
    const r = await updateIndex({
      fetch: await serve(tampered, sig),
      store: s.store,
      publicKey: keys.publicKey,
    });
    expect(r).toEqual({ ok: false, error: 'signature check failed', kept: 2 });
    expect(s.get()?.count).toBe(2);
  });

  it('keeps the old index when the download fails', async () => {
    const s = memStore(index('2026-12-01T00:00:00Z'));
    const r = await updateIndex({
      fetch: await serve('', '', 503),
      store: s.store,
      publicKey: keys.publicKey,
    });
    expect(r.ok).toBe(false);
    expect(s.get()?.generatedAt).toBe('2026-12-01T00:00:00Z');
  });

  it('does not replace a newer stored index with an older one', async () => {
    const s = memStore(index('2026-12-07T00:00:00Z'));
    const r = await updateIndex({
      fetch: await serve(body, sig),
      store: s.store,
      publicKey: keys.publicKey,
    });
    expect(r).toMatchObject({ ok: true, updated: false });
    expect(s.get()?.generatedAt).toBe('2026-12-07T00:00:00Z');
  });

  it('rejects an unknown format even when signed', async () => {
    const v2 = JSON.stringify({ ...index('2026-12-08T00:00:00Z'), format: 2 });
    const sig2 = await signIndex(new TextEncoder().encode(v2), keys.privateKey);
    const r = await updateIndex({
      fetch: await serve(v2, sig2),
      store: memStore().store,
      publicKey: keys.publicKey,
    });
    expect(r).toMatchObject({ ok: false, error: 'unknown index format 2' });
  });
});
