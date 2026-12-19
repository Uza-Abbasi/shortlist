// T3.4 Gemini one-click mode: the request (design §7, risk check S4 format B),
// reading the answer, and plain messages for each failure. UrlFetchApp and
// PropertiesService are small fakes; no key or network is used.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSrc } = require('./helpers/loadSrc');
const { number, fictional } = require('./helpers/lines');

const g = loadSrc('SettingsModel.js', 'Links.js', 'FileNamer.js', 'ResumeParser.js', 'PromptBuilder.js', 'AnswerChecker.js',
  'WordMarks.js', 'Dialogs.js', 'GeminiClient.js');

let props = {};
global.PropertiesService = { getUserProperties: () => ({
  getProperty: (k) => (k in props ? props[k] : null),
  setProperty: (k, v) => { props[k] = v; },
  deleteProperty: (k) => { delete props[k]; },
}) };
let fetched = null;
function respond(code, body) {
  global.UrlFetchApp = { fetch: (url, options) => { fetched = { url, options }; return { getResponseCode: () => code, getContentText: () => JSON.stringify(body) }; } };
}
const answer = (parts) => ({ candidates: [{ content: { parts } }] });

test('the request: format B, the key in a header, the reply schema, errors returned rather than thrown', () => {
  const r = g.geminiRequest_('PROMPT', 'gemini-flash-lite-latest', 'KEY');
  assert.equal(r.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent');
  assert.equal(r.options.method, 'post');
  assert.equal(r.options.headers['x-goog-api-key'], 'KEY');
  assert.equal(r.options.muteHttpExceptions, true);
  const body = JSON.parse(r.options.payload);
  assert.equal(body.contents[0].parts[0].text, 'PROMPT');
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
  assert.deepEqual(body.generationConfig.responseJsonSchema.required, ['jobs', 'bullets', 'add', 'gaps', 'cut_first']);
  assert.ok(!r.url.includes('KEY'), 'the key never goes in the URL');
});

test('the answer is the text of the parts that are not thoughts', () => {
  props = { GEMINI_KEY: 'KEY' };
  respond(200, answer([{ text: 'thinking…', thought: true }, { text: '{"jobs":[],' }, { text: '"bullets":[]}' }]));
  assert.equal(g.askGemini_('PROMPT', 'fast'), '{"jobs":[],"bullets":[]}');
  assert.ok(fetched.url.includes('gemini-flash-lite-latest'));
});

test('Thorough uses gemini-flash-latest; anything else is Fast', () => {
  props = { GEMINI_KEY: 'KEY' };
  respond(200, answer([{ text: '{}' }]));
  g.askGemini_('P', 'thorough');
  assert.ok(fetched.url.includes('/models/gemini-flash-latest:'));
  g.askGemini_('P', 'nonsense');
  assert.ok(fetched.url.includes('/models/gemini-flash-lite-latest:'));
});

test('each failure gets a plain message', () => {
  props = {};
  assert.throws(() => g.askGemini_('P', 'fast'), /Add a Gemini key in Shortlist → Settings/);
  props = { GEMINI_KEY: 'KEY' };
  const cases = [
    [400, { error: { message: 'API key not valid. Please pass a valid API key.' } }, /Gemini didn't accept that key/],
    [403, { error: { message: 'Permission denied' } }, /Gemini didn't accept that key/],
    [429, { error: { message: 'Resource has been exhausted' } }, /free limit/],
    [404, { error: { message: 'models/x is not found' } }, /couldn't find that model/],
    [503, { error: { message: 'The model is overloaded' } }, /Gemini is busy/],
    [200, { candidates: [{ finishReason: 'SAFETY' }] }, /empty answer/],
  ];
  cases.forEach(([code, body, message]) => {
    respond(code, body);
    assert.throws(() => g.askGemini_('P', 'fast'), message, String(code));
  });
  global.UrlFetchApp = { fetch: () => { throw new Error('Address unavailable'); } };
  assert.throws(() => g.askGemini_('P', 'fast'), /Couldn't reach Gemini/);
});

test('saving a key trims it, refuses an empty one, and forgetting removes it; the dialog only learns whether one is saved', () => {
  props = {};
  g.saveGeminiKey('  abc123  ');
  assert.equal(props.GEMINI_KEY, 'abc123');
  assert.throws(() => g.saveGeminiKey('   '), /Paste your Gemini key/);
  g.loadSettings_ = () => g.normalizeSettings({});
  const data = g.settingsDialogData();
  assert.equal(data.hasGeminiKey, true);
  assert.ok(!JSON.stringify(data).includes('abc123'));
  g.forgetGeminiKey();
  assert.equal('GEMINI_KEY' in props, false);
  assert.equal(g.settingsDialogData().hasGeminiKey, false);
});

test('the AI mode and Gemini model are saved with the settings: copy-paste and Fast by default', () => {
  assert.equal(g.normalizeSettings({}).aiMode, 'paste');
  assert.equal(g.normalizeSettings({ aiMode: 'gemini' }).aiMode, 'gemini');
  assert.equal(g.normalizeSettings({ aiMode: 'other' }).aiMode, 'paste');
  assert.equal(g.normalizeSettings({}).geminiModel, 'fast');
  assert.equal(g.normalizeSettings({ geminiModel: 'thorough' }).geminiModel, 'thorough');
  assert.equal(g.normalizeSettings({ geminiModel: 'pro' }).geminiModel, 'fast');
});

test('Save in Settings keeps the AI mode and model; the Tailor dialog learns the mode and whether a key is saved', () => {
  let stored = null;
  g.openResume_ = () => ({ getName: () => 'Jordan Lee Resume' });
  g.readResume = () => ({ lines: number(fictional()) });
  g.storeSettings_ = (x) => { stored = g.normalizeSettings(x); return stored; };
  g.loadSettings_ = () => g.normalizeSettings({});
  g.saveSettingsFromDialog({ resumeLink: 'https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdEfGh/edit',
    level: 2, fileName: { base: 'Jordan Lee Resume' }, useDefaultFolder: true, aiMode: 'gemini', geminiModel: 'thorough' });
  assert.equal(stored.aiMode, 'gemini');
  assert.equal(stored.geminiModel, 'thorough');
  g.loadSettings_ = () => stored;
  props = { GEMINI_KEY: 'KEY' };
  const data = g.tailorDialogData();
  assert.equal(data.aiMode, 'gemini');
  assert.equal(data.hasGeminiKey, true);
  assert.ok(!JSON.stringify(data).includes('KEY'));
});

test('Ask Gemini builds the prompt, asks, and returns the checked reply and its text', () => {
  props = { GEMINI_KEY: 'KEY' };
  const model = g.parseResume(number(fictional()), {});
  const reply = JSON.stringify({ jobs: [], bullets: [{ id: 'J3.B2', action: 'remove', reason: 'Admin work' }], add: [], gaps: [], cut_first: [] });
  respond(200, answer([{ text: reply }]));
  g.loadSettings_ = () => g.normalizeSettings({ geminiModel: 'fast' });
  const r = g.askGeminiFor({ model, jobDescription: 'Senior Product Analyst', level: 2, notes: [] });
  assert.equal(r.reply, reply);
  assert.equal(r.result.ok, true);
  assert.equal(r.result.bullets['J3.B2'].action, 'remove');
  assert.ok(JSON.parse(fetched.options.payload).contents[0].parts[0].text.includes('[J3.B2] Organized team files'));
});

// Found on Google (2026-12-19): new AI Studio keys start with "AQ." and Google
// answers 401 ACCESS_TOKEN_TYPE_UNSUPPORTED. Making another key doesn't help,
// so the message says so instead of sending the person round in circles.
test('a new-format key that Google refuses gets its own message, pointing to Copy prompt and the README', () => {
  props = { GEMINI_KEY: 'AQ.KEY' };
  respond(401, { error: { code: 401, message: 'API key not valid. Please pass a valid API key.', status: 'UNAUTHENTICATED',
    details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'ACCESS_TOKEN_TYPE_UNSUPPORTED' }] } });
  assert.throws(() => g.askGemini_('P', 'fast'), (e) => /AQ\./.test(e.message) && /Copy prompt/.test(e.message) && /README/.test(e.message) &&
    !/create a new one/.test(e.message));
  respond(401, { error: { code: 401, message: 'API key not valid.', status: 'UNAUTHENTICATED' } });
  assert.throws(() => g.askGemini_('P', 'fast'), /Gemini didn't accept that key/);
});

test('a request that runs out of time says so, instead of "couldn\'t reach Gemini"', () => {
  props = { GEMINI_KEY: 'k' };
  global.UrlFetchApp = { fetch: () => { throw new Error('Exception: Timeout: https://generativelanguage.googleapis.com/v1beta/models/x'); } };
  assert.throws(() => g.askGemini_('P', 'thorough'), /took too long.*choose Fast/);
  assert.throws(() => g.askGemini_('P', 'fast'), (e) => /took too long/.test(e.message) && !/Fast/.test(e.message));
});
