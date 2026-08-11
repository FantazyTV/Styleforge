/**
 * Bitstring Status List v1.0: the revocation surface.
 *
 * The whole point is that revocation is checkable by a third party rather than only
 * inside the passport (architecture/CLAUDE.md, design principle 4). The creator flips
 * a bit and republishes; any verifier holding the credential can read that bit without
 * asking us anything.
 *
 * One index per pass, so revoking one app's access does not revoke another's.
 */
import { gunzipSync, gzipSync } from 'node:zlib';
import { createHash, randomInt } from 'node:crypto';
import { CompactSign, compactVerify, importJWK } from 'jose';
import type { JWK } from 'jose';

/** The spec's minimum list length. Short lists leak how many credentials exist. */
export const STATUS_LIST_SIZE = 131_072;

/** The creator's local, mutable copy. `publishStatusList` turns it into a signed artifact. */
export interface StatusList {
  /** The URL a credential's `statusListCredential` points at. */
  id: string;
  issuer: string;
  bits: Uint8Array;
  /** Indexes already handed out, so allocation never collides. */
  allocated: Set<number>;
}

export function createStatusList(id: string, issuer: string): StatusList {
  return { id, issuer, bits: new Uint8Array(STATUS_LIST_SIZE / 8), allocated: new Set() };
}

/**
 * Indexes are random, not sequential: a sequential index would tell every verifier
 * roughly how many passes the creator has granted and in what order.
 */
export function allocateIndex(list: StatusList): number {
  let index = randomInt(STATUS_LIST_SIZE);
  while (list.allocated.has(index)) index = randomInt(STATUS_LIST_SIZE);
  list.allocated.add(index);
  return index;
}

/** Bit order per spec: index 0 is the most significant bit of the first byte. */
export function setRevoked(list: StatusList, index: number, revoked = true): void {
  if (index < 0 || index >= STATUS_LIST_SIZE) throw new RangeError(`status index ${index} out of range`);
  const mask = 0x80 >> (index % 8);
  const byte = index >> 3;
  list.bits[byte] = revoked ? list.bits[byte] | mask : list.bits[byte] & ~mask;
}

/**
 * Sign the list as a `BitstringStatusListCredential`. This is what gets served to
 * verifiers, so it is signed: an unsigned status list can be swapped by anything
 * sitting between the verifier and us.
 */
export async function publishStatusList(list: StatusList, privateKey: JWK): Promise<string> {
  const credential = {
    '@context': ['https://www.w3.org/ns/credentials/v2'],
    id: list.id,
    type: ['VerifiableCredential', 'BitstringStatusListCredential'],
    issuer: list.issuer,
    validFrom: new Date().toISOString(),
    credentialSubject: {
      id: `${list.id}#list`,
      type: 'BitstringStatusList',
      statusPurpose: 'revocation',
      // Multibase base64url (the `u` prefix) of the GZIP-compressed bitstring.
      encodedList: `u${Buffer.from(gzipSync(list.bits)).toString('base64url')}`,
    },
  };
  const key = await importJWK(privateKey, 'ES256');
  return new CompactSign(new TextEncoder().encode(JSON.stringify(credential)))
    .setProtectedHeader({ alg: 'ES256', typ: 'vc+jwt' })
    .sign(key);
}

/**
 * Name the exact published list a verifier read.
 *
 * The digest is over the signed artifact as fetched, so two verifiers that read the same
 * head produce the same string and a verifier that read an older one cannot claim
 * otherwise. It is content-free: the artifact is public, and the bitstring it covers says
 * which passes are revoked, never anything about a field value (threat-model T-6).
 *
 * This is the one-hash sliver of a transparency log. There is no tree, no inclusion proof
 * and no auditor: it makes a stale read non-repudiable for a verifier that emits receipts,
 * and does nothing at all about one that does not.
 */
export function headDigest(publishedJws: string): string {
  return createHash('sha256').update(publishedJws).digest('base64url');
}

/**
 * Read one bit out of a published list. Throws if the list does not verify, does not
 * cover the index, or is not the list the credential named: the caller is expected to
 * turn any throw into a denial (root CLAUDE.md, code rule 5).
 *
 * @returns true when the entry is revoked.
 */
export async function readStatus(
  publishedList: string,
  publicKey: JWK,
  index: number,
  expectedListId: string,
): Promise<boolean> {
  const key = await importJWK(publicKey, 'ES256');
  const { payload } = await compactVerify(publishedList, key);
  const credential = JSON.parse(new TextDecoder().decode(payload));

  if (credential.id !== expectedListId) {
    throw new Error(`status list is ${credential.id}, credential named ${expectedListId}`);
  }
  const subject = credential.credentialSubject;
  if (subject?.statusPurpose !== 'revocation') {
    throw new Error(`status list purpose is ${subject?.statusPurpose}, expected revocation`);
  }
  const encoded: string = subject.encodedList;
  if (!encoded?.startsWith('u')) throw new Error('encodedList is not multibase base64url');

  const bits = gunzipSync(Buffer.from(encoded.slice(1), 'base64url'));
  const byte = index >> 3;
  if (index < 0 || byte >= bits.length) throw new RangeError(`status index ${index} outside published list`);
  return (bits[byte] & (0x80 >> (index % 8))) !== 0;
}
