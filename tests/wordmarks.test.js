// T3.5 Added-word highlight: markAddedWords marks the words in the AI's new
// text that aren't in the source, so small added claims stand out.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSrc } = require('./helpers/loadSrc');

const { markAddedWords } = loadSrc('WordMarks.js');

function added(source, text) {
  const segments = markAddedWords(source, text);
  assert.equal(segments.map((s) => s.text).join(''), text, 'segments cover the whole text');
  return segments.filter((s) => s.added).map((s) => s.text);
}

test('a phrase added in the middle: "and pricing decisions"', () => {
  assert.deepEqual(added(
    'Conducted user research with 1,200 customers to guide product design for 3 onboarding flows',
    'Conducted user research with 1,200 customers to guide product and pricing decisions for 3 onboarding flows'),
  ['and pricing decisions']);
});

test('two words added inside a phrase: "and margin"', () => {
  assert.deepEqual(added(
    'Built cloud cost models that identified $2.1M in savings across 8 services',
    'Built cloud cost and margin models that identified $2.1M in savings across 8 services'),
  ['and margin']);
});

test('reordering, case, punctuation and hyphens mark nothing', () => {
  assert.deepEqual(added('Built monthly revenue forecasts for a $300M subscription business', 'For a $300M subscription business, built monthly revenue forecasts.'), []);
  assert.deepEqual(added('Led reliability improvement initiative', 'led reliability-improvement initiative'), []);
});

test('numbers count as words, written the same way', () => {
  assert.deepEqual(added('Saved 10 hours per week', 'Saved 12 hours per week'), ['12']);
  assert.deepEqual(added('Served 1,200 buyers', 'Served 1200 buyers'), []);
});

test('with no source, every word is added; empty text gives no segments', () => {
  assert.deepEqual(added('', 'Wrote SQL queries'), ['Wrote SQL queries']);
  assert.deepEqual(markAddedWords('anything', ''), []);
});
