// T2.4–T2.6 Answer checker: checkAnswer reads the AI's reply, enforces the
// level and protections, and flags risky rewrites (design §8).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSrc } = require('./helpers/loadSrc');
const { P, number, fictional } = require('./helpers/lines');

const { parseResume, checkAnswer } = loadSrc('ResumeParser.js', 'AnswerChecker.js');

function model(prefs) {
  return parseResume(number(fictional()), prefs);
}

function reply(parts) {
  return JSON.stringify(Object.assign({ jobs: [], bullets: [], add: [], gaps: [], cut_first: [] }, parts));
}

function check(text, opts, prefs) {
  return checkAnswer(text, model(prefs), Object.assign({ level: 2, notes: [] }, opts));
}

const KEEP_B1 = { bullets: [{ id: 'J1.B1', action: 'rewrite', text: 'Built weekly operating reviews for regional leaders', reason: 'Shorter' }] };

// ---------- T2.4 reading replies ----------

test('reads clean JSON', () => {
  const result = check(reply(KEEP_B1));
  assert.equal(result.ok, true);
  assert.equal(result.bullets['J1.B1'].action, 'rewrite');
  assert.equal(result.bullets['J1.B1'].text, 'Built weekly operating reviews for regional leaders');
  assert.equal(result.bullets['J1.B1'].reason, 'Shorter');
});

test('reads JSON inside ```json fences', () => {
  const result = check('```json\n' + reply(KEEP_B1) + '\n```');
  assert.equal(result.ok, true);
  assert.equal(result.bullets['J1.B1'].action, 'rewrite');
});

test('ignores chat text before and after the JSON', () => {
  const result = check("Sure! Here's my review of your resume:\n\n" + reply(KEEP_B1) +
    '\n\nLet me know if you want changes. Good luck :}');
  assert.equal(result.ok, true);
  assert.equal(result.bullets['J1.B1'].action, 'rewrite');
});

test('reads JSON written with curly quotes', () => {
  const curly = reply(KEEP_B1).replace(/"([^"]*)"/g, '\u201c$1\u201d');
  const result = check(curly);
  assert.equal(result.ok, true);
  assert.equal(result.bullets['J1.B1'].reason, 'Shorter');
});

test('keeps curly quotes inside text when the JSON itself is fine', () => {
  const result = check(reply({ bullets: [{ id: 'J1.B1', action: 'keep', reason: 'Matches \u201cleadership\u201d in the posting' }] }));
  assert.equal(result.bullets['J1.B1'].reason, 'Matches \u201cleadership\u201d in the posting');
});

test('removes trailing commas', () => {
  const text = '{"jobs":[],"bullets":[{"id":"J1.B1","action":"remove","reason":"Not relevant",},],"gaps":[],}';
  const result = check(text);
  assert.equal(result.ok, true);
  assert.equal(result.bullets['J1.B1'].action, 'remove');
});

test('braces and commas inside strings are not mistaken for JSON', () => {
  const result = check(reply({ bullets: [{ id: 'J1.B1', action: 'keep', reason: 'Shows {scope}, ] and ,} fine' }] }));
  assert.equal(result.ok, true);
  assert.equal(result.bullets['J1.B1'].reason, 'Shows {scope}, ] and ,} fine');
});

test('a stray { in the chat text before the JSON is skipped', () => {
  const result = check('Here is the {updated review: ' + reply(KEEP_B1));
  assert.equal(result.ok, true);
  assert.equal(result.bullets['J1.B1'].action, 'rewrite');
});

test('empty input is not readable', () => {
  assert.deepEqual(check(''), { ok: false, reason: 'empty' });
  assert.deepEqual(check('   \n  '), { ok: false, reason: 'empty' });
});

test('prose only, cut-off JSON or the wrong JSON is not readable', () => {
  assert.deepEqual(check('I think your resume looks great! Keep everything.'), { ok: false, reason: 'unreadable' });
  assert.deepEqual(check('{"bullets":[{"id":"J1.B1","action":"keep"'), { ok: false, reason: 'unreadable' });
  assert.deepEqual(check('{"answer":"yes"}'), { ok: false, reason: 'unreadable' });
  assert.deepEqual(check('[1, 2, 3]'), { ok: false, reason: 'unreadable' });
});
