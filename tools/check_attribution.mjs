import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

function git(...args) {
  return execFileSync('git', ['--no-replace-objects', ...args], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

function check(label, author, committer, message) {
  const identities = [author, committer];
  for (const match of message.matchAll(/^[ \t]*co-authored-by[ \t]*:[ \t]*(.*)$/gim)) {
    identities.push(match[1]);
  }
  if (identities.some(value => /\bclaude\b|\bno-?reply@anthropic\.com\b/i.test(value.normalize('NFKC')))) {
    console.error(`${label}: Claude cannot be an author, committer or co-author.`);
    process.exitCode = 1;
  }
}

const [mode, target] = process.argv.slice(2);
if (mode === 'commit-msg') {
  check('Commit', git('var', 'GIT_AUTHOR_IDENT'), git('var', 'GIT_COMMITTER_IDENT'),
    readFileSync(target, 'utf8'));
} else if (mode === 'history' && /^[a-f0-9]{40}$/.test(target)) {
  if (git('rev-parse', '--is-shallow-repository').trim() === 'true') {
    throw new Error('Full commit history is required for attribution checks.');
  }
  const log = git('log', '-z', '--format=%H%x00%an <%ae>%x00%cn <%ce>%x00%B', target, '--');
  const fields = log.split('\0');
  for (let i = 0; i < fields.length - 1; i += 4) {
    check(fields[i], fields[i + 1], fields[i + 2], fields[i + 3]);
  }
} else {
  throw new Error('Expected commit-msg <file> or history <full commit SHA>.');
}
