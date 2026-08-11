/**
 * The latency figures in docs/engineering/latency-and-optimisation.md, reproduced.
 *
 * A performance claim in a deck that no script reproduces is exactly the kind of
 * unsourced figure this project argues against, so the numbers in that document are
 * baked in below as a baseline and this run either meets them or says it did not.
 *
 * Deliberately not part of `npm test`: wall-clock timing in CI is noise, and a slower
 * machine failing the build would teach us nothing. Run it by hand, on a quiet machine,
 * with `npm run bench`.
 */
import { createPassport, issuePresentation } from './credentials/passport.ts';
import {
  allocateIndex,
  createStatusList,
  publishStatusList,
  readStatus,
  setRevoked,
} from './credentials/status-list.ts';
import { DEMO_PROFILE } from './verifier/session.ts';
import { checkAccess } from './verifier/check-access.ts';

/** p50 and p95 in milliseconds, from the run recorded in the latency document. */
const BASELINE: Record<string, { p50: number; p95: number; n: number }> = {
  createPassport: { p50: 0.71, p95: 0.95, n: 50 },
  issuePresentation: { p50: 1.5, p95: 2.7, n: 200 },
  publishStatusList: { p50: 0.9, p95: 1.2, n: 100 },
  readStatus: { p50: 0.88, p95: 1.18, n: 200 },
  checkAccess: { p50: 2.2, p95: 3.0, n: 200 },
};

/** Sizes in bytes, same run. Deterministic given the profile, so these are near-equalities. */
const BASELINE_SIZES: Record<string, number> = {
  'SD-JWT presentation, 2 of 8 disclosed': 1578,
  'Published status list, empty': 728,
  'Published status list, one revocation': 742,
};

/**
 * The gate is p50 at twice the baseline, not p95 at a tight margin.
 *
 * Four runs of this script on the reference machine moved p95 by 25-40% on the
 * sub-millisecond operations, so a 25% p95 gate would fail on noise about half the time
 * and teach us to ignore it (D-032). p50 at 2x still catches everything worth catching:
 * an unbatched key import, a network hop appearing in a local path, a model in the
 * verification path. p95 is printed either way, because the tail is what a verifier feels.
 */
const REGRESSION_THRESHOLD = 2;

/** A payload growing past this means a field stopped being withheld. Sizes are deterministic. */
const SIZE_TOLERANCE = 0.1;

const STATUS_LIST_URL = 'https://consent.example/status/bench';

function percentile(sorted: readonly number[], fraction: number): number {
  const rank = Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1);
  return sorted[rank];
}

/** Warm once, then time `n` runs of the operation exactly as the demo calls it. */
async function measure(name: string, operation: () => Promise<unknown>): Promise<boolean> {
  const { p50: basePMedian, p95: baseP95, n } = BASELINE[name];
  await operation();
  const samples: number[] = [];
  for (let run = 0; run < n; run += 1) {
    const start = performance.now();
    await operation();
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  const p50 = percentile(samples, 0.5);
  const p95 = percentile(samples, 0.95);
  const ratio = p50 / basePMedian;
  const verdict = ratio > REGRESSION_THRESHOLD ? `[REGRESSION] ${ratio.toFixed(2)}x p50` : '[ok]';
  console.log(
    `${name.padEnd(20)} p50 ${p50.toFixed(2)} ms (was ${basePMedian.toFixed(2)})` +
      `   p95 ${p95.toFixed(2)} ms (was ${baseP95.toFixed(2)})   n=${n}   ${verdict}`,
  );
  return ratio <= REGRESSION_THRESHOLD;
}

function reportSize(name: string, bytes: number): boolean {
  const baseline = BASELINE_SIZES[name];
  const within = Math.abs(bytes - baseline) <= baseline * SIZE_TOLERANCE;
  console.log(
    `${name.padEnd(38)} ${String(bytes).padStart(5)} bytes (was ${baseline})` +
      `   ${within ? '[ok]' : '[CHANGED] check what entered the payload'}`,
  );
  return within;
}

const passport = await createPassport(DEMO_PROFILE);
const statusList = createStatusList(STATUS_LIST_URL, DEMO_PROFILE.did);
const statusListIndex = allocateIndex(statusList);
const emptyList = await publishStatusList(statusList, passport.privateKey);

// One pass's worth of disclosure: the style-transfer purpose narrows eight leaves to two.
const disclosure = {
  fields: ['terms.styleTransfer', 'attribution'] as const,
  purpose: 'style-transfer' as const,
  expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  statusListIndex,
  statusListCredential: STATUS_LIST_URL,
};
const presentation = await issuePresentation(passport, disclosure);
const fetchStatusList = async (): Promise<string> => emptyList;

console.log(`node ${process.version}, ${process.arch}, single core, no network\n`);

const results = [
  await measure('createPassport', () => createPassport(DEMO_PROFILE)),
  await measure('issuePresentation', () => issuePresentation(passport, disclosure)),
  await measure('publishStatusList', () => publishStatusList(statusList, passport.privateKey)),
  await measure('readStatus', () =>
    readStatus(emptyList, passport.publicKey, statusListIndex, STATUS_LIST_URL),
  ),
  await measure('checkAccess', () =>
    checkAccess({
      presentation,
      creatorPublicKey: passport.publicKey,
      fetchStatusList,
      statusListPublicKey: passport.publicKey,
    }),
  ),
];

console.log('');
setRevoked(statusList, statusListIndex);
results.push(
  reportSize('SD-JWT presentation, 2 of 8 disclosed', Buffer.byteLength(presentation)),
  reportSize('Published status list, empty', Buffer.byteLength(emptyList)),
  reportSize(
    'Published status list, one revocation',
    Buffer.byteLength(await publishStatusList(statusList, passport.privateKey)),
  ),
);

const regressions = results.filter((ok) => !ok).length;
console.log(
  regressions === 0
    ? '\n[verified] every p50 within 2x of the documented baseline, every payload within 10%'
    : `\n[warning] ${regressions} figure(s) off the documented baseline`,
);
process.exitCode = regressions === 0 ? 0 : 1;
