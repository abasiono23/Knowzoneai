import { generateKeyPair } from 'node:crypto';
import { promisify } from 'node:util';

import { SignJWT, importPKCS8 } from 'jose';
import { describe, expect, it } from 'vitest';

import { AppleRejected, verifyAppleJws } from '../src/services/apple-store.js';

// The real verifier (not mocked here): it must reject anything that isn't a genuine Apple-signed JWS.
describe('verifyAppleJws', () => {
  it('rejects a payload that isn’t a readable JWS', async () => {
    await expect(verifyAppleJws('not-a-jws')).rejects.toBeInstanceOf(AppleRejected);
  });

  it('rejects a valid JWS that carries no Apple certificate chain', async () => {
    const { privateKey } = await promisify(generateKeyPair)('ec', { namedCurve: 'P-256' });
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    // A perfectly valid ES256 JWS — but signed by us, with no x5c chain. Not Apple.
    const jws = await new SignJWT({ productId: 'knowzone_plus_month' })
      .setProtectedHeader({ alg: 'ES256' })
      .sign(await importPKCS8(pem, 'ES256'));
    await expect(verifyAppleJws(jws)).rejects.toBeInstanceOf(AppleRejected);
  });
});
