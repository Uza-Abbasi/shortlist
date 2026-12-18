const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadFiles } = require('./helpers/loadSrc');

const g = loadFiles(path.join(__dirname, 'fixtures', 'harness'), ['first.js', 'second.js']);

test('functions in one file can call functions in another', () => {
  assert.equal(g.harnessFirst(), 42);
});

test('returned arrays compare with deepStrictEqual', () => {
  assert.deepStrictEqual(g.harnessList(), [1, 2]);
});
