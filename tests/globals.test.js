// Apps Script runs every .js file in one shared global scope, so two files
// declaring the same top-level const or function name would break the whole
// script on Google's side. Load them all together, as Google does.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = path.join(__dirname, '..', 'src');

test('all source files load together without clashing names', () => {
  const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.js')).sort();
  assert.ok(files.length >= 5, 'found ' + files.join(', '));
  const context = vm.createContext({});
  for (const file of files) {
    assert.doesNotThrow(
      () => vm.runInContext(fs.readFileSync(path.join(SRC, file), 'utf8'), context, { filename: file }),
      file
    );
  }
});

test('the clash check catches a duplicate top-level name', () => {
  const context = vm.createContext({});
  vm.runInContext('const SHARED_NAME = 1;', context);
  assert.throws(() => vm.runInContext('const SHARED_NAME = 2;', context), /already been declared/);
});
