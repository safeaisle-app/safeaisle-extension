/**
 * Builds the signed recall index from the public CPSC Recalls API.
 *
 *   npm run index:build                 # writes dist-index/recalls.json (unsigned)
 *   SIGNING_KEY=... npm run index:build # also writes recalls.json.sig, then verifies it
 *
 * Options: --input <file.json> uses a saved API response instead of downloading.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FORMAT_VERSION, type IndexRecall, type RecallIndex } from '../src/recall-index/format';
import { normaliseRecall, type CpscRecall } from '../src/recall-index/normalise';
import { PUBLIC_KEY } from '../src/recall-index/public-key';
import { signIndex, verifyIndex } from '../src/recall-index/signature';

const API =
  'https://www.saferproducts.gov/RestWebServices/Recall?format=json&RecallDateStart=1973-01-01';
const OUT = 'dist-index';
/** Refuse to publish an index that is suspiciously small (API outage, format change). */
const MIN_RECALLS = 5000;

async function load(): Promise<CpscRecall[]> {
  const i = process.argv.indexOf('--input');
  if (i > 0 && process.argv[i + 1]) {
    return JSON.parse(await readFile(process.argv[i + 1]!, 'utf8')) as CpscRecall[];
  }
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(API, { headers: { 'User-Agent': 'safeaisle-index-builder' } });
      if (!res.ok) throw new Error(`CPSC API returned ${res.status}`);
      return (await res.json()) as CpscRecall[];
    } catch (err) {
      if (attempt >= 3) throw err;
      console.warn(`Download failed (attempt ${attempt}), retrying: ${String(err)}`);
      await new Promise((r) => setTimeout(r, 5000 * attempt));
    }
  }
}

async function main(): Promise<void> {
  const raw = await load();
  const byId = new Map<string, IndexRecall>();
  for (const r of raw) {
    const entry = normaliseRecall(r);
    if (entry) byId.set(entry.id, entry); // later records with the same number replace earlier ones
  }
  const recalls = [...byId.values()].sort(
    (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id),
  );
  if (recalls.length < MIN_RECALLS && !process.argv.includes('--input')) {
    throw new Error(
      `Only ${recalls.length} recalls; expected at least ${MIN_RECALLS}. Not publishing.`,
    );
  }

  const index: RecallIndex = {
    format: FORMAT_VERSION,
    generatedAt: new Date().toISOString(),
    source: 'CPSC',
    count: recalls.length,
    recalls,
  };
  const bytes = new TextEncoder().encode(JSON.stringify(index));
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, 'recalls.json'), bytes);

  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const key = process.env.SIGNING_KEY?.trim();
  let signed = false;
  if (key) {
    const sig = await signIndex(bytes, key);
    if (!(await verifyIndex(bytes, sig, PUBLIC_KEY))) {
      throw new Error(
        'Signature does not verify with the public key in src/recall-index/public-key.ts',
      );
    }
    await writeFile(join(OUT, 'recalls.json.sig'), sig);
    signed = true;
  }
  const meta = {
    format: FORMAT_VERSION,
    generatedAt: index.generatedAt,
    count: index.count,
    sha256,
    signed,
  };
  await writeFile(join(OUT, 'meta.json'), JSON.stringify(meta, null, 2));

  const withModels = recalls.filter((r) => r.models.length).length;
  const withUpcs = recalls.filter((r) => r.upcs.length).length;
  console.log(
    `Wrote ${recalls.length} recalls (${(bytes.length / 1e6).toFixed(1)} MB), ` +
      `${withModels} with model numbers, ${withUpcs} with UPCs, signed: ${signed}`,
  );
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
