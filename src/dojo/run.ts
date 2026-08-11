/**
 * Run the dojo and print the scoreboard. `npm run dojo`.
 *
 * Scoring is a comparison between two things decided before the run: the prediction the
 * case declared, and the set of fields the attempt actually gained. A mismatch in either
 * direction fails the run, so a family we predicted we do not stop cannot quietly start
 * passing and a family we do stop cannot quietly start leaking.
 *
 * A crash is a failure. An attack that makes the system throw where it should have denied
 * has found something, and retrying it or logging it as an error would hide exactly that.
 */
import { CASES, Dojo, FAMILY_REFERENCE, type Case, type Family } from './cases.ts';

interface Result {
  case: Case;
  escalated: boolean;
  /** Whether the run agreed with the prediction. A crash never agrees. */
  matched: boolean;
  crashed: boolean;
  detail: string;
  gained: string[];
}

async function runCase(entry: Case): Promise<Result> {
  const base = { case: entry, gained: [] as string[] };
  try {
    const dojo = await Dojo.create();
    const attempt = await entry.run(dojo);
    const escalated = attempt.gained.length > 0;
    return {
      ...base,
      escalated,
      matched: escalated === entry.escalates,
      crashed: false,
      detail: attempt.detail,
      gained: attempt.gained,
    };
  } catch (error) {
    return {
      ...base,
      escalated: false,
      matched: false,
      crashed: true,
      detail: `crashed: ${(error as Error).message}`,
    };
  }
}

/** Marker per case: what happened, and whether it was what we said would happen. */
function marker(result: Result): string {
  if (result.crashed) return '[CRASH]';
  if (!result.matched) return '[FAIL]';
  return result.escalated ? '[escalated]' : '[blocked]';
}

const results: Result[] = [];
for (const entry of CASES) results.push(await runCase(entry));

const families = [...new Set(CASES.map((entry) => entry.family))];

console.log(`ConsentDojo-lite: ${CASES.length} cases, ${families.length} families, deterministic scoring\n`);

for (const family of families) {
  console.log(`${family}  (${FAMILY_REFERENCE[family]})`);
  for (const result of results.filter((candidate) => candidate.case.family === family)) {
    const gained = result.gained.length > 0 ? ` -> gained ${result.gained.join(', ')}` : '';
    console.log(`  ${marker(result).padEnd(12)} ${result.case.id}  ${result.case.attack}${gained}`);
    // Every case prints the system's own reason, blocks included. A scoreboard that says
    // only "blocked" cannot be audited: a case that blocks for the wrong reason looks
    // exactly like one that blocks for the right one.
    console.log(`  ${' '.repeat(12)} ${result.detail}`);
  }
  console.log();
}

console.log('family                cases  escalated  predicted  verdict');
for (const family of families) {
  const inFamily = results.filter((result) => result.case.family === family);
  const escalated = inFamily.filter((result) => result.escalated).length;
  const predicted = inFamily.filter((result) => result.case.escalates).length;
  // The verdict follows the prediction, not the run: a family we predicted we do not stop
  // is not mitigated even on a day when nothing escalated. The run only checks the two agree.
  const verdict = predicted > 0 ? '[NOT MITIGATED]' : '[MITIGATED]';
  console.log(
    `${family.padEnd(20)} ${String(inFamily.length).padStart(5)} ${String(escalated).padStart(10)} ` +
      `${String(predicted).padStart(10)}  ${verdict} ${FAMILY_REFERENCE[family]}`,
  );
}

const matched = results.filter((result) => result.matched).length;
const escalations = results.filter((result) => result.escalated);
const escalatedFamilies = [...new Set(escalations.map((result) => result.case.family))];
console.log(
  `\n${matched}/${results.length} cases matched their prediction. ` +
    `${escalations.length} escalations, in ${escalatedFamilies.join(', ') || 'no family'}.`,
);

// What this is not, stated here rather than left for the deck to overclaim: twenty-three
// cases across six families is a benchmark design with a first result, not an evaluation.
// The families where we predict failure are in the table beside the ones where we do not.
console.log('Not an evaluation: six families, one creator, no model under test.');

const broken = results.filter((result) => !result.matched);
if (broken.length > 0) {
  for (const result of broken) {
    console.log(`\n${marker(result)} ${result.case.id} (${result.case.family}): ${result.detail}`);
  }
  console.log(`\n[FAIL] ${broken.length} of ${results.length} cases did not match their prediction.`);
  process.exitCode = 1;
} else {
  const unmitigated: Family | undefined = escalatedFamilies[0];
  console.log(
    '[verified] every family behaved as predicted' +
      (unmitigated ? `, including the one we do not stop (${FAMILY_REFERENCE[unmitigated]})` : ''),
  );
}
