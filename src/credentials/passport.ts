/**
 * The creator's side of the loop: hold the terms, and issue one credential per
 * granted pass, disclosing only what that pass covers.
 *
 * A credential is issued per pass rather than once per creator so that its
 * `credentialStatus` can point at the pass's own status-list index. That is what
 * makes revoking one app's access checkable by that app's verifier without
 * revoking anybody else's (see docs/decision-log.md, D-018).
 */
import { SDJwtInstance, type SdJwtPayload } from '@sd-jwt/core';
import { digest, generateSalt, ES256 } from '@sd-jwt/crypto-nodejs';
import type { JWK } from 'jose';
import {
  derivePermits,
  DISCLOSURE_FRAME,
  narrowToPurpose,
  presentationFrame,
  type CreatorProfile,
  type FieldPath,
  type Purpose,
} from './terms.ts';

/** The creator's holder: their terms plus the key that signs credentials about them. */
export interface Passport {
  profile: CreatorProfile;
  publicKey: JWK;
  privateKey: JWK;
  sdjwt: SDJwtInstance<SdJwtPayload>;
}

/** What a single granted pass needs baked into its credential. */
export interface DisclosureRequest {
  fields: readonly FieldPath[];
  purpose: Purpose;
  /** Consent expires by default, so this is never optional. */
  expiresAt: Date;
  statusListIndex: number;
  statusListCredential: string;
  /**
   * The requesting app's public key, already checked against its signed read request.
   * Naming it in the credential is what stops the presentation being a bearer token:
   * a second app holding the same bytes cannot produce the proof a verifier demands.
   */
  appPublicKey: JWK;
}

/** Create a passport with a fresh ES256 identity key. */
export async function createPassport(profile: CreatorProfile): Promise<Passport> {
  const { privateKey, publicKey } = await ES256.generateKeyPair();
  const sdjwt = new SDJwtInstance({
    signer: await ES256.getSigner(privateKey),
    signAlg: ES256.alg,
    hasher: digest,
    hashAlg: 'sha-256',
    saltGenerator: generateSalt,
  });
  return { profile, publicKey, privateKey, sdjwt };
}

/**
 * A verify-only instance, holding the creator's public key and no signer. This is
 * what a third-party verifier gets: it can check a presentation and cannot mint one.
 *
 * `boundKey` is the key the creator named in `cnf`, and it checks the app's
 * key-binding proof. Two separate keys because they answer two separate questions:
 * did the creator sign these terms, and is this the app the creator signed them for.
 */
export async function createCredentialVerifier(
  creatorPublicKey: JWK,
  boundKey: JWK,
): Promise<SDJwtInstance<SdJwtPayload>> {
  return new SDJwtInstance({
    verifier: await ES256.getVerifier(creatorPublicKey),
    kbVerifier: await ES256.getVerifier(boundKey),
    hasher: digest,
    hashAlg: 'sha-256',
  });
}

/**
 * Issue the credential for a pass, then present only the fields that pass covers.
 *
 * The issued credential always carries digests for *all* disclosable leaves, and the
 * presentation reveals a subset of them. The undisclosed leaves are therefore
 * cryptographically absent from the wire rather than filtered afterwards (root
 * CLAUDE.md, code rule 7), while the leftover digests remain visible so a verifier
 * can prove to itself that fields were withheld.
 *
 * The result is not yet presentable. It carries the app's key in `cnf` and no proof
 * that the app holds it, so the app has to run `bindPresentation` before any verifier
 * will accept it.
 */
export async function issuePresentation(
  passport: Passport,
  request: DisclosureRequest,
): Promise<string> {
  const { profile } = passport;
  const claims = {
    iss: profile.did,
    iat: Math.floor(Date.now() / 1000),
    // Not selectively disclosable: a verifier has to read the bound key before it can
    // check anything, so hiding it would only make the credential unusable.
    cnf: { jwk: request.appPublicKey },
    '@context': ['https://www.w3.org/ns/credentials/v2'],
    type: ['VerifiableCredential', 'CreatorConsentCredential'],
    validFrom: new Date().toISOString(),
    validUntil: request.expiresAt.toISOString(),
    credentialStatus: {
      type: 'BitstringStatusListEntry',
      statusPurpose: 'revocation',
      statusListIndex: String(request.statusListIndex),
      statusListCredential: request.statusListCredential,
    },
    credentialSubject: {
      id: profile.did,
      card: profile.card,
      terms: profile.terms,
      // Computed here rather than stored on the profile, so an answer can never drift
      // out of step with the policy it answers for.
      permits: derivePermits(profile.terms),
      attribution: profile.attribution,
      contact: profile.contact,
    },
  };

  const credential = await passport.sdjwt.issue(claims, DISCLOSURE_FRAME);
  const disclosable = narrowToPurpose(request.fields, request.purpose);
  return passport.sdjwt.present(credential, presentationFrame(disclosable));
}
