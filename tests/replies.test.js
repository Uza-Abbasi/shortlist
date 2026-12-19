// T2.8 Real chatbot replies: the prompt in fixtures/prompts/fictional-level2.txt
// (what buildPrompt makes for the fictional resume and job posting) was pasted
// into ChatGPT, Claude and Gemini, and each reply was copied with the app's own
// Copy button. See fixtures/replies/README.md. The place names in the resume
// and posting were changed afterwards, and a BACKGROUND block was added to the
// prompt; the replies are kept until they're captured again.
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
const PROMPT_SHA256_PREFIX = '9540f57c8b742b7f';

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

test('chatgpt: one line of copied text; a removed bullet is left out of cut_first', () => {
  assert.ok(!readReply('chatgpt').includes('\n'), 'ChatGPT\'s Copy button joins the lines with spaces');
  const result = checkReply('chatgpt');
  assert.deepEqual(changed(result), ['J1.B4 rewrite', 'J3.B2 remove']);
  assert.deepEqual(result.bullets['J1.B4'].flags, []);
  assert.deepEqual(result.cutFirst, ['J1.B3', 'J2.B4', 'J2.B3', 'J1.B1', 'J3.B1']);
});

test('claude: a whole job in cut_first is kept at level 2 and dropped at level 1', () => {
  assert.deepEqual(changed(checkReply('claude')), ['J1.B3 remove', 'J3.B2 remove']);
  assert.equal(checkReply('claude', 2).cutFirst[0], 'J3');
  assert.ok(!checkReply('claude', 1).cutFirst.includes('J3'));
});

test('gemini: the ```json fence is skipped; the job removal stands only at level 2', () => {
  assert.ok(readReply('gemini').startsWith('```json'));
  const level2 = checkReply('gemini', 2);
  assert.equal(level2.jobs.J3.action, 'remove');
  assert.deepEqual(changed(level2), ['J1.B2 rewrite', 'J1.B3 remove', 'J1.B6 rewrite', 'J3.B1 remove', 'J3.B2 remove']);

  const level1 = checkReply('gemini', 1);
  assert.equal(level1.jobs.J3.action, 'keep');
  assert.equal(level1.warnings.length, 1);
});
