// Prints the key of the dependency caches: a hash of .nvmrc and of package-lock.json without the version of the app,
// which changes in every PR. With a git revision, the key of the files of that revision.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [revision] = process.argv.slice(2);
const read = (file) => (revision ? execFileSync('git', ['show', `${revision}:${file}`]) : readFileSync(file));

const lock = JSON.parse(read('package-lock.json'));
delete lock.version;
if (lock.packages?.['']) delete lock.packages[''].version;
console.log(createHash('sha256').update(read('.nvmrc')).update(JSON.stringify(lock)).digest('hex'));
