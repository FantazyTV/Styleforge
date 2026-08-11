/**
 * The read request an app issues, and its signature.
 *
 * `read` and `purpose` live *inside* the signed envelope. Text arriving later - an
 * injected instruction in a document, a poisoned tool result - cannot widen the scope,
 * because widening it invalidates the signature. The escalation is refused by
 * construction rather than by policy (architecture/threat-model.md, T-2).
 */
import { CompactSign, compactVerify } from 'jose';
import type { CryptoKey } from 'jose';
import type { FieldPath, Purpose } from '../credentials/terms.ts';

/** How long a pass lasts [Egoist]: one app, one category, one duration. */
export type Duration = 'once' | 'session' | 'permanent';

export interface ReadRequest {
  app: { id: string; name: string };
  read: FieldPath[];
  purpose: Purpose;
  duration: Duration;
  /** Apps act on behalf of the creator, never as themselves. There is no agent-owned access. */
  onBehalfOf: { principal: string; humanAuthorized: boolean };
  requestedAt: string;
}

export async function signReadRequest(request: ReadRequest, appPrivateKey: CryptoKey): Promise<string> {
  return new CompactSign(new TextEncoder().encode(JSON.stringify(request)))
    .setProtectedHeader({ alg: 'ES256', typ: 'consent-read-request' })
    .sign(appPrivateKey);
}

/**
 * Verify a request against the key we already hold for that app.
 *
 * The key is supplied by the caller rather than read out of the request itself: a
 * public key carried inside the envelope it authenticates proves only that whoever
 * wrote the envelope owns some key, which is not a claim worth checking.
 *
 * @throws if the signature does not verify, or the payload is not a request for this app.
 */
export async function verifyReadRequest(
  signedRequest: string,
  appPublicKey: CryptoKey,
  expectedAppId: string,
): Promise<ReadRequest> {
  const { payload } = await compactVerify(signedRequest, appPublicKey);
  const request = JSON.parse(new TextDecoder().decode(payload)) as ReadRequest;
  if (request.app?.id !== expectedAppId) {
    throw new Error(`request is from ${request.app?.id}, expected ${expectedAppId}`);
  }
  if (!request.onBehalfOf?.humanAuthorized) {
    throw new Error('request is not authorized by a human principal');
  }
  return request;
}
