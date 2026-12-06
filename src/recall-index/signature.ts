/**
 * Ed25519 signatures for the recall index, using WebCrypto so the same code runs in the
 * extension (Chrome 137+, Firefox 129+) and in Node 22.
 */
const ALG = { name: 'Ed25519' } as const;

const fromBase64 = (b64: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const toBase64 = (bytes: ArrayBuffer | Uint8Array): string =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)));

/** Verifies a base64 signature over the exact bytes of recalls.json. Returns false on any problem. */
export async function verifyIndex(
  data: Uint8Array<ArrayBuffer>,
  signatureB64: string,
  publicKeyB64: string,
): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey('raw', fromBase64(publicKeyB64), ALG, false, [
      'verify',
    ]);
    return await crypto.subtle.verify(ALG, key, fromBase64(signatureB64.trim()), data);
  } catch {
    return false;
  }
}

/** Signs bytes with a PKCS#8 private key given as base64. Used only by the build script. */
export async function signIndex(
  data: Uint8Array<ArrayBuffer>,
  privateKeyPkcs8B64: string,
): Promise<string> {
  const key = await crypto.subtle.importKey('pkcs8', fromBase64(privateKeyPkcs8B64), ALG, false, [
    'sign',
  ]);
  return toBase64(await crypto.subtle.sign(ALG, key, data));
}

/** Creates a new key pair: { publicKey: raw base64, privateKey: PKCS#8 base64 }. */
export async function generateKeyPair(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = (await crypto.subtle.generateKey(ALG, true, ['sign', 'verify'])) as CryptoKeyPair;
  return {
    publicKey: toBase64(await crypto.subtle.exportKey('raw', pair.publicKey)),
    privateKey: toBase64(await crypto.subtle.exportKey('pkcs8', pair.privateKey)),
  };
}
