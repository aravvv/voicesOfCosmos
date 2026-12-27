// Land a commit only on a green run.
//
// Twice a commit went out with a failing check because the suite's output was
// read after the push. This runs both suites first, prints what they said, and
// commits and pushes only if they passed. A red run stops here with nothing
// committed.
//
//   node tools/land.mjs "the commit message"
//
// The browser check serves the same staged copy that publishes, so what was
// checked is what goes out.

import { spawnSync } from 'node:child_process';

// A run with nothing to commit is a mistake, not a deploy retry: twice a
// changelog edit failed on a bad anchor, the script ran anyway, and an empty
// commit went out with a green gate. `--deploy-retry` is the one real case for
// an empty push: re-running a deploy that failed on GitHub's side.
const args = process.argv.slice(2);
const retry = args.includes('--deploy-retry');
const message = args.filter((arg) => arg !== '--deploy-retry').join(' ').trim();
if (!message) {
  console.error('usage: node tools/land.mjs "the commit message" [--deploy-retry]');
  process.exit(2);
}

const dirty = spawnSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).stdout.trim();
if (!dirty && !retry) {
  console.error('nothing to commit: the working tree has no changes. Nothing was run, nothing was pushed.');
  process.exit(2);
}

const run = (command, args) => {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  return { ok: result.status === 0, output };
};

const unit = run('npm', ['test', '--silent']);
const unitTail = unit.output.split('\n').filter((line) => /^# (pass|fail)/.test(line)).join(' ');
console.log(`unit tests: ${unit.ok ? 'green' : 'RED'} ${unitTail}`);
if (!unit.ok) {
  console.log(unit.output.split('\n').slice(-25).join('\n'));
  console.error('nothing committed: the unit tests failed');
  process.exit(1);
}

const browser = run('node', ['web/test/browser/moment.mjs']);
const summary = browser.output.split('\n').filter((line) => /checks (passed|failed)/.test(line)).join(' ');
console.log(`browser check: ${browser.ok ? 'green' : 'RED'} ${summary}`);
if (!browser.ok) {
  console.log(
    browser.output
      .split('\n')
      .filter((line) => /^(FAIL|- )/.test(line) || /checks failed/.test(line))
      .slice(0, 20)
      .join('\n')
  );
  console.error('nothing committed: the browser check failed');
  process.exit(1);
}

const git = (args) => {
  const result = spawnSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.status !== 0) {
    console.error(result.stderr || result.stdout);
    process.exit(result.status ?? 1);
  }
  return result.stdout;
};

git(['add', '-A']);
// --allow-empty only for a deploy retry, where there is deliberately nothing to
// change; anything else with an empty tree has already stopped above.
git([
  '-c',
  'user.name=Arav',
  '-c',
  'user.email=104076331+aravvv@users.noreply.github.com',
  'commit',
  ...(retry ? ['--allow-empty'] : []),
  '-m',
  message,
]);
git(['push', 'origin', 'main']);
console.log(`landed: ${git(['log', '--oneline', '-1']).trim()}`);
