// Checks that the three protected paths are exactly as you received them.
//
// The baseline is the floor we handed over, found one of two ways:
//
// - A clone of our repo has the commit named in .github/floor-baseline, the
//   last time we changed the floor. That file sits outside the protected paths
//   because a commit cannot name itself.
// - A copy made with "Use this template" starts from a single fresh commit, so
//   the commit named there does not exist in it. Its first commit is the floor
//   as it stood when the copy was made, and that is the baseline instead.
//
// Pushing your own commits moves neither.
//
// A speed bump, not a control: anything in a repo can be edited, this file
// included. It is here so that an accident is caught before you submit rather
// than after.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const PROTECTED = ['fixtures', 'verification', '.github/workflows'];
const BASELINE_FILE = '.github/floor-baseline';

const git = (...args: string[]): string =>
  execFileSync('git', args, { encoding: 'utf8' }).trim();

const succeeds = (...args: string[]): boolean => {
  try {
    execFileSync('git', args, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

if (!succeeds('rev-parse', '--git-dir')) {
  console.error('Not a git repository, so there is no baseline to compare against.');
  process.exit(1);
}

const recorded = existsSync(BASELINE_FILE) ? readFileSync(BASELINE_FILE, 'utf8').trim() : '';
const hasRecorded =
  recorded !== '' &&
  succeeds('cat-file', '-e', `${recorded}^{commit}`) &&
  succeeds('merge-base', '--is-ancestor', recorded, 'HEAD');

// A shallow clone (`git clone --depth 1`) has neither the recorded commit nor
// the root commit: git reports the boundary as the root, and the comparison
// would pass without having checked anything. Say so rather than print a false
// pass.
if (!hasRecorded && git('rev-parse', '--is-shallow-repository') === 'true') {
  console.error('This is a shallow clone, so the baseline commit is not present.');
  console.error('Run `git fetch --unshallow`, then try again.');
  process.exit(1);
}

const baseline = hasRecorded
  ? recorded
  : (git('rev-list', '--max-parents=0', 'HEAD').split('\n').pop() ?? '');
const source = hasRecorded ? BASELINE_FILE : 'first commit';
const label = `baseline ${baseline.slice(0, 7)} (${source})`;

const diff = execFileSync('git', ['diff', baseline, '--', ...PROTECTED], { encoding: 'utf8' });

if (diff.trim() === '') {
  console.log(`Untouched: ${PROTECTED.join(', ')} — ${label}`);
  process.exit(0);
}

console.error(`Changed since ${label}:\n`);
console.error(git('diff', '--stat', baseline, '--', ...PROTECTED));
console.error('\nThese three paths are the floor. Revert them before you submit.\n');
console.error(diff);
process.exit(1);
