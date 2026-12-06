import { describe, expect, it } from 'vitest';
import { generateKeyPair, signIndex, verifyIndex } from './signature';
import { PUBLIC_KEY } from './public-key';

const bytes = (s: string) => new TextEncoder().encode(s);

describe('index signatures', () => {
  it('verifies a signature made with the matching key', async () => {
    const { publicKey, privateKey } = await generateKeyPair();
    const sig = await signIndex(bytes('{"format":1}'), privateKey);
    expect(await verifyIndex(bytes('{"format":1}'), sig, publicKey)).toBe(true);
  });
  it('rejects changed data, another key, and garbage', async () => {
    const a = await generateKeyPair();
    const b = await generateKeyPair();
    const sig = await signIndex(bytes('{"format":1}'), a.privateKey);
    expect(await verifyIndex(bytes('{"format":2}'), sig, a.publicKey)).toBe(false);
    expect(await verifyIndex(bytes('{"format":1}'), sig, b.publicKey)).toBe(false);
    expect(await verifyIndex(bytes('{"format":1}'), 'not-base64!', a.publicKey)).toBe(false);
  });
  it('ships a 32-byte Ed25519 public key', () => expect(atob(PUBLIC_KEY)).toHaveLength(32));
});
