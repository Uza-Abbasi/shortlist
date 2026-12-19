// T2.8 Real chatbot replies: the prompt in fixtures/prompts/fictional-level2.txt
// (what buildPrompt makes for the fictional resume and job posting) was pasted
// into ChatGPT, Claude and Gemini, and each reply was copied with the app's own
// Copy button. See fixtures/replies/README.md.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { loadSrc } = require('./helpers/loadSrc');
const { number, fictional } = require('./helpers/lines');

const { parseResume, checkAnswer } = loadSrc('ResumeParser.js', 'AnswerChecker.js');

const FIXTURES = path.join(__dirname, 'fixtures');
// Fingerprint of the prompt these replies answered.
const PROMPT_SHA256_PREFIX = '4397dc74ecd41e56';

function readReply(name) {
  return fs.readFileSync(path.join(FIXTURES, 'replies', name + '.txt'), 'utf8');
}

function checkReply(name, level) {
  return checkAnswer(readReply(name), parseResume(number(fictional()), {}), { level: level || 2, notes: [] });
}

function changed(result) {
  return Object.entries(result.bullets)
    .filter(([, b]) => b.action !== 'keep')
    .map(([id, b]) => id + ' ' + b.action);
}

test('the replies answer the current prompt', () => {
  const prompt = fs.readFileSync(path.join(FIXTURES, 'prompts', 'fictional-level2.txt'));
  const sha = crypto.createHash('sha256').update(prompt).digest('hex');
  assert.equal(sha.slice(0, 16), PROMPT_SHA256_PREFIX,
    'The prompt changed. Send the new prompt to the three chatbots again, replace the replies, and update this fingerprint.');
});

for (const name of ['chatgpt', 'claude', 'gemini']) {
  test(name + ': the reply is readable, covers every bullet and has no warnings', () => {
    const result = checkReply(name);
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.deepEqual(result.warnings, []);
    const skipped = Object.keys(result.bullets).filter((id) => result.bullets[id].flags.includes('skipped'));
    assert.deepEqual(skipped, [], 'bullets the AI did not mention');
    assert.equal(Object.keys(result.bullets).length, 15);
    assert.ok(result.gaps.length >= 1 && result.gaps.length <= 5);
    assert.ok(result.cutFirst.length >= 1);
  });
}

test('chatgpt: one line of copied text; a "rewrite" that repeats the bullet unchanged counts as a keep', () => {
  assert.ok(!readReply('chatgpt').includes('\n'), 'ChatGPT\'s Copy button joins the lines with spaces');
  assert.ok(/"id":\s*"J1\.B2",\s*"action":\s*"rewrite"/.test(readReply('chatgpt')), 'the reply marks J1.B2 as a rewrite');
  const result = checkReply('chatgpt');
  assert.deepEqual(changed(result), ['J1.B1 rewrite', 'J1.B4 rewrite', 'J3.B2 remove']);
  assert.deepEqual(result.bullets['J1.B4'].flags, []);
  assert.deepEqual(result.cutFirst, ['J3.B1', 'J2.B1', 'J2.B2', 'J2.B4', 'J1.B5', 'J1.B3']);
});

test('claude: a whole job in cut_first is kept at level 2 and dropped at level 1', () => {
  assert.deepEqual(changed(checkReply('claude')), ['J1.B3 remove', 'J1.B5 remove', 'J3.B2 remove']);
  assert.ok(checkReply('claude', 2).cutFirst.includes('J3'));
  assert.ok(!checkReply('claude', 1).cutFirst.includes('J3'));
});

test('gemini: the job removal stands only at level 2', () => {
  const level2 = checkReply('gemini', 2);
  assert.equal(level2.jobs.J3.action, 'remove');
  assert.deepEqual(changed(level2),
    ['J1.B1 rewrite', 'J1.B4 rewrite', 'J1.B8 rewrite', 'J2.B3 rewrite', 'J3.B1 remove', 'J3.B2 remove']);

  const level1 = checkReply('gemini', 1);
  assert.equal(level1.jobs.J3.action, 'keep');
  assert.equal(level1.warnings.length, 1);
});

test('with the BACKGROUND block, no chatbot calls the degree a gap (Phase 2 review issue 7)', () => {
  for (const name of ['chatgpt', 'claude', 'gemini']) {
    const gaps = checkReply(name).gaps.map((gap) => gap.requirement + ' ' + gap.reason).join(' | ');
    assert.ok(!/degree|bachelor/i.test(gaps), name + ': ' + gaps);
  }
});
