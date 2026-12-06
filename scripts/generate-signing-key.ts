/**
 * Creates a new Ed25519 key pair for signing the recall index.
 * Writes the private key to the file given as the first argument (never print it or commit it)
 * and prints the public key to paste into src/recall-index/public-key.ts.
 *
 *   npx tsx scripts/generate-signing-key.ts <private-key-file>
 */
import { writeFile } from 'node:fs/promises';
import { generateKeyPair } from '../src/recall-index/signature';

const file = process.argv[2];
if (!file) {
  console.error('Usage: tsx scripts/generate-signing-key.ts <private-key-file>');
  process.exit(1);
}
const { publicKey, privateKey } = await generateKeyPair();
await writeFile(file, privateKey, { mode: 0o600 });
console.log(publicKey);
