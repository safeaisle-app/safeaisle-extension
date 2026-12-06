/**
 * Public key that recalls.json must be signed with (Ed25519, raw, base64).
 * The matching private key lives only in the GitHub Actions secret INDEX_SIGNING_KEY.
 * To rotate: run scripts/generate-signing-key.ts, update this value and the secret, and ship a new extension version.
 */
export const PUBLIC_KEY = 'LYlhO5ObyGNFcd5yx0dkIgGUBW8N4dcINzprG7mLX+U=';
