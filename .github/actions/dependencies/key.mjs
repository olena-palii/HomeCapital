import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [revision] = process.argv.slice(2);
const readAtRevisionOrWorkingTree = (file) =>
  revision ? execFileSync('git', ['show', `${revision}:${file}`]) : readFileSync(file);

const withoutAppVersionThatChangesInEveryPr = (lock) => {
  delete lock.version;
  if (lock.packages?.['']) delete lock.packages[''].version;
  return lock;
};

const lock = withoutAppVersionThatChangesInEveryPr(JSON.parse(readAtRevisionOrWorkingTree('package-lock.json')));
const dependencyCacheKey = createHash('sha256')
  .update(readAtRevisionOrWorkingTree('.nvmrc'))
  .update(JSON.stringify(lock))
  .digest('hex');
console.log(dependencyCacheKey);
