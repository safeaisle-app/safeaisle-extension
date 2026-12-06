import { FORMAT_VERSION, type RecallIndex } from './format';
import { verifyIndex } from './signature';

/** Where the daily index is published (GitHub Pages, see docs/recall-index.md). */
export const INDEX_BASE_URL = 'https://safeaisle-app.github.io/safeaisle-extension';

export interface IndexStore {
  load(): Promise<RecallIndex | null>;
  save(index: RecallIndex): Promise<void>;
}

export type UpdateResult =
  | { ok: true; updated: boolean; count: number; generatedAt: string }
  | { ok: false; error: string; kept: number };

interface Deps {
  fetch: typeof fetch;
  store: IndexStore;
  publicKey: string;
  baseUrl?: string;
}

/**
 * Downloads recalls.json and its signature, and replaces the stored index only if the signature
 * verifies, the format is known, and the file is newer. On any failure the last good index stays.
 */
export async function updateIndex({
  fetch,
  store,
  publicKey,
  baseUrl = INDEX_BASE_URL,
}: Deps): Promise<UpdateResult> {
  const current = await store.load().catch(() => null);
  const fail = (error: string): UpdateResult => ({ ok: false, error, kept: current?.count ?? 0 });
  try {
    const [dataRes, sigRes] = await Promise.all([
      fetch(`${baseUrl}/recalls.json`, { cache: 'no-cache' }),
      fetch(`${baseUrl}/recalls.json.sig`, { cache: 'no-cache' }),
    ]);
    if (!dataRes.ok || !sigRes.ok)
      return fail(`download failed (${dataRes.status}/${sigRes.status})`);
    const bytes = new Uint8Array(await dataRes.arrayBuffer());
    if (!(await verifyIndex(bytes, await sigRes.text(), publicKey)))
      return fail('signature check failed');

    const index = JSON.parse(new TextDecoder().decode(bytes)) as RecallIndex;
    if (index.format !== FORMAT_VERSION)
      return fail(`unknown index format ${String(index.format)}`);
    if (!Array.isArray(index.recalls) || index.recalls.length !== index.count)
      return fail('index is incomplete');
    if (current && index.generatedAt <= current.generatedAt) {
      return { ok: true, updated: false, count: current.count, generatedAt: current.generatedAt };
    }
    await store.save(index);
    return { ok: true, updated: true, count: index.count, generatedAt: index.generatedAt };
  } catch (err) {
    return fail(err instanceof Error ? err.message : String(err));
  }
}
