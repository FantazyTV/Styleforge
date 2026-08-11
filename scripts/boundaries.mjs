/**
 * The companion's import boundary, enforced instead of promised.
 *
 * Pica reports what the receipts already say. If `src/companion/` ever imports the
 * session, the verifier's decision, or the passport, it stops being a view over the
 * receipt log and starts being a second data path - and a second data path is how a
 * companion ends up narrating something the receipts never recorded
 * (architecture/companion.md, design law 3; root CLAUDE.md code rule 4).
 *
 * The rule is one line: everything `src/companion/` imports is a type, and it comes from
 * the receipt module. A comment saying so is not a boundary. This is.
 *
 * Run as part of `npm test`.
 */
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';

const COMPANION_DIR = new URL('../src/companion/', import.meta.url);
const ALLOWED_SOURCE = '../verifier/receipts.ts';

/** Static `import ... from '...'`, `export ... from '...'`, and dynamic `import('...')`. */
const IMPORT = /(?:^|\n)\s*(import|export)\s+(type\s+)?[^;]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]/g;

const files = (await readdir(COMPANION_DIR)).filter((name) => name.endsWith('.ts'));
assert.ok(files.length > 0, 'the boundary check found no companion modules, so it checked nothing');

let checked = 0;
for (const file of files) {
  const source = await readFile(new URL(file, COMPANION_DIR), 'utf8');
  for (const [statement, , typeOnly, staticSource, dynamicSource] of source.matchAll(IMPORT)) {
    const from = staticSource ?? dynamicSource;
    const where = `src/companion/${file}: ${statement.trim().split('\n')[0]}`;
    assert.equal(from, ALLOWED_SOURCE, `${where}\n  imports ${from}, only ${ALLOWED_SOURCE} is allowed`);
    // A value import would let the companion call into the verifier, not just name its shapes.
    assert.ok(typeOnly, `${where}\n  is a value import, the companion may import types only`);
    checked += 1;
  }
}

console.log(
  `[verified] ${files.length} companion module(s), ${checked} import(s), ` +
    `all type-only from ${ALLOWED_SOURCE}`,
);
