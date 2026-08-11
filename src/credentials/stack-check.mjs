/**
 * Phase 0 spike: can @sd-jwt/core issue a CreatorConsentCredential, present a
 * purpose-narrowed subset of it, and have a verifier confirm that the withheld
 * fields are cryptographically absent rather than filtered out?
 *
 * Scratch only. Promotes to src/credentials/ if the assertions hold.
 */
import { SDJwtInstance } from '@sd-jwt/core';
// ES256.getSigner/getVerifier wrap the bare getSigner/getVerifier exports, which
// additionally require the WebCrypto key and hash algorithm descriptors.
import { digest, generateSalt, ES256 } from '@sd-jwt/crypto-nodejs';
import assert from 'node:assert/strict';

const { privateKey, publicKey } = await ES256.generateKeyPair();

const sdjwt = new SDJwtInstance({
  signer: await ES256.getSigner(privateKey),
  verifier: await ES256.getVerifier(publicKey),
  signAlg: ES256.alg,
  hasher: digest,
  hashAlg: 'sha-256',
  saltGenerator: generateSalt,
});

// The creator's own terms, shaped as in architecture/data-model.md.
const claims = {
  iss: 'did:key:z6MkCreatorPlaceholder',
  iat: Math.floor(Date.now() / 1000),
  '@context': ['https://www.w3.org/ns/credentials/v2'],
  type: ['VerifiableCredential', 'CreatorConsentCredential'],
  credentialSubject: {
    id: 'did:key:z6MkCreatorPlaceholder',
    card: 'ego.ist/i/placeholder',
    terms: {
      training: { allowed: false, exceptions: [] },
      styleTransfer: { allowed: true, attribution: 'required' },
      likeness: { allowed: false },
      voice: { allowed: false },
      remix: { allowed: true, commercial: false, shareAlike: true },
      quotation: { allowed: true, maxProportion: 0.1 },
    },
    attribution: { name: 'Placeholder Creator', url: 'https://example.invalid', required: true },
    contact: 'licensing@example.invalid',
  },
};

// Every leaf the creator might withhold is made selectively disclosable at issue.
// A field not listed here is always visible, so this frame is the privacy ceiling.
const disclosureFrame = {
  credentialSubject: {
    _sd: ['contact', 'attribution'],
    terms: {
      _sd: ['training', 'styleTransfer', 'likeness', 'voice', 'remix', 'quotation'],
    },
  },
};

const credential = await sdjwt.issue(claims, disclosureFrame);
console.log('issued, disclosures in credential:', credential.split('~').length - 2);

// A style-transfer tool asks only what its declared purpose justifies.
const presentationFrame = {
  credentialSubject: { terms: { styleTransfer: true } },
};
const presentation = await sdjwt.present(credential, presentationFrame);
console.log('presented, disclosures in presentation:', presentation.split('~').length - 2);

const verified = await sdjwt.verify(presentation);
const subject = verified.payload.credentialSubject;

assert.deepEqual(subject.terms.styleTransfer, { allowed: true, attribution: 'required' },
  'the disclosed field must survive verification');
assert.equal(subject.terms.training, undefined, 'training policy must not leak');
assert.equal(subject.contact, undefined, 'contact must not leak');

// Code rule 7: undisclosed fields are absent from the wire, not filtered after the fact.
// If they were merely filtered, their plaintext would still appear in the presentation.
assert.ok(!presentation.includes('licensing@example.invalid'),
  'withheld contact must be cryptographically absent from the presentation');
assert.ok(!presentation.includes('exceptions'),
  'withheld training terms must be cryptographically absent from the presentation');

// Fail closed: a tampered presentation must not verify.
const tampered = presentation.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'));
await assert.rejects(() => sdjwt.verify(tampered), 'a tampered presentation must be rejected');

console.log('[verified] issue -> selective disclosure -> verify, withheld fields absent');
