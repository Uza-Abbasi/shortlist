// Apps Script runs every .js file in one shared global scope, so two files
// declaring the same top-level const or function name would break the whole
// script on Google's side. Load them all together, as Google does.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = path.join(__dirname, '..', 'src');

// A second `function` with the same name doesn't throw: the later file
// silently wins. Load each file into its own context, list the function and
// var names it declares, and report names declared by more than one file.
function findClashes(sources) {
  const owners = {};
  Object.keys(sources).forEach((file) => {
    const context = vm.createContext({});
    vm.runInContext(sources[file], context, { filename: file });
    Object.keys(context).forEach((name) => { (owners[name] = owners[name] || []).push(file); });
  });
  return Object.keys(owners).filter((name) => owners[name].length > 1).sort();
}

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

test('the clash check catches a function declared in two files', () => {
  assert.deepEqual(findClashes({ 'a.js': 'function shared_() {}\nvar onlyA = 1;', 'b.js': 'function shared_() {}' }), ['shared_']);
  assert.deepEqual(findClashes({ 'a.js': 'function one_() {}', 'b.js': 'function two_() {}' }), []);
});

test('no function or var name is declared in two source files', () => {
  const sources = {};
  fs.readdirSync(SRC).filter((f) => f.endsWith('.js')).forEach((f) => {
    sources[f] = fs.readFileSync(path.join(SRC, f), 'utf8');
  });
  assert.deepEqual(findClashes(sources), []);
});
