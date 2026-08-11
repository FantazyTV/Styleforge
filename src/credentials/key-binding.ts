/**
 * The app's half of the proof: a key-binding JWT over the presentation it holds.
 *
 * Everything else in `credentials/` is the creator's side. This is the one piece the
 * requesting app performs itself, and it has to be, because that is the whole point:
 * the credential names the app's public key in `cnf`, and only the holder of the
 * matching private key can produce a presentation a verifier will accept.
 *
 * Without this a presentation is a bearer token. Whoever copies the bytes - out of a
 * log, a cache, an agent passing them along - can present them as their own
 * (architecture/threat-model.md, T-4).
 */
import { SDJwtInstance, type SdJwtPayload } from '@sd-jwt/core';
import { digest, generateSalt, ES256 } from '@sd-jwt/crypto-nodejs';
import type { JWK } from 'jose';

/** What a verifier demands of the proof: that it names them, and answers their challenge. */
export interface Binding {
  /** The verifier being presented to. A proof addressed elsewhere is refused. */
  audience: string;
  /** The challenge that verifier issued for this check, so an old proof does not pass twice. */
  nonce: string;
}

/**
 * Sign a key-binding JWT over the presentation and append it.
 *
 * No presentation frame is passed: the creator already decided what this presentation
 * discloses, and the app is in no position to widen it. `undefined` keeps exactly the
 * disclosures that arrived and adds the proof over their hash.
 */
export async function bindPresentation(
  presentation: string,
  appPrivateKey: JWK,
  binding: Binding,
): Promise<string> {
  const holder = new SDJwtInstance<SdJwtPayload>({
    kbSigner: await ES256.getSigner(appPrivateKey),
    kbSignAlg: ES256.alg,
    hasher: digest,
    hashAlg: 'sha-256',
    saltGenerator: generateSalt,
  });
  return holder.present(presentation, undefined, {
    kb: {
      payload: {
        iat: Math.floor(Date.now() / 1000),
        aud: binding.audience,
        nonce: binding.nonce,
      },
    },
  });
}
