/**
 * Shortlist — Gemini one-click mode (design §7, risk check S4 format B).
 * Sends the same prompt as copy-paste mode to generateContent with a JSON
 * schema, so the reply always parses, and turns each failure into a plain
 * message. The key lives only in the user's private UserProperties.
 */

const GEMINI_KEY_PROPERTY = 'GEMINI_KEY';
// "-latest" aliases keep Shortlist working when Google retires a version.
const GEMINI_MODELS = { fast: 'gemini-flash-lite-latest', thorough: 'gemini-flash-latest' };
const GEMINI_KEY_PAGE = 'https://aistudio.google.com/apikey';
const GEMINI_MESSAGES = {
  noKey: 'Add a Gemini key in Shortlist → Settings, or use Copy prompt.',
  emptyKey: 'Paste your Gemini key first.',
  badKey: 'Gemini didn\'t accept that key. Check it in Shortlist → Settings, or create a new one at ' + GEMINI_KEY_PAGE + '.',
  keyType: 'Google is refusing this kind of Gemini key right now (new keys that start with "AQ." get this error), so making ' +
    'another key may not help. Use Copy prompt for now, and see "Gemini key refused" in the README.',
  quota: 'Gemini\'s free limit is used up for now. Use Copy prompt instead, or try again later.',
  model: 'Gemini couldn\'t find that model. Switch between Fast and Thorough in Shortlist → Settings, or use Copy prompt.',
  busy: 'Gemini is busy right now. Try again in a minute, or use Copy prompt.',
  empty: 'Gemini sent back an empty answer. Try again, or use Copy prompt.',
  other: 'Gemini couldn\'t answer that (error {code}). Try again, or use Copy prompt.',
  network: 'Couldn\'t reach Gemini. Try again, or use Copy prompt.',
  timeout: 'Gemini took too long to answer. Try again, or use Copy prompt.',
  timeoutThorough: 'Gemini took too long to answer. Try again, choose Fast in Shortlist → Settings, or use Copy prompt.',
};

const GEMINI_STRING = { type: 'string' };
function geminiList_(properties, required) {
  return { type: 'array', items: { type: 'object', properties, required } };
}
// The prompt's REPLY FORMAT as JSON Schema.
const GEMINI_REPLY_SCHEMA = {
  type: 'object',
  properties: {
    jobs: geminiList_({ id: GEMINI_STRING, action: { type: 'string', enum: ['keep', 'remove'] }, reason: GEMINI_STRING }, ['id', 'action', 'reason']),
    bullets: geminiList_({ id: GEMINI_STRING, action: { type: 'string', enum: ['keep', 'rewrite', 'remove'] }, text: GEMINI_STRING, reason: GEMINI_STRING },
      ['id', 'action', 'reason']),
    add: geminiList_({ job: GEMINI_STRING, text: GEMINI_STRING, reason: GEMINI_STRING }, ['job', 'text', 'reason']),
    gaps: geminiList_({ requirement: GEMINI_STRING, reason: GEMINI_STRING }, ['requirement', 'reason']),
    cut_first: { type: 'array', items: GEMINI_STRING },
  },
  required: ['jobs', 'bullets', 'add', 'gaps', 'cut_first'],
};

/** The request for UrlFetchApp. The key goes in a header, never in the URL. */
function geminiRequest_(prompt, model, key) {
  return {
    url: 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
    options: {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': key },
      muteHttpExceptions: true,
      payload: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: GEMINI_REPLY_SCHEMA },
      }),
    },
  };
}

/** Sends the prompt; returns the reply text, or throws a plain message. choice: 'fast' | 'thorough'. */
function askGemini_(prompt, choice) {
  const key = PropertiesService.getUserProperties().getProperty(GEMINI_KEY_PROPERTY);
  if (!key) throw new Error(GEMINI_MESSAGES.noKey);
  const request = geminiRequest_(prompt, GEMINI_MODELS[choice] || GEMINI_MODELS.fast, key);
  let response;
  try {
    response = UrlFetchApp.fetch(request.url, request.options);
  } catch (e) {
    if (!/timed? ?out/i.test(String(e && e.message))) throw new Error(GEMINI_MESSAGES.network);
    throw new Error(choice === 'thorough' ? GEMINI_MESSAGES.timeoutThorough : GEMINI_MESSAGES.timeout);
  }
  const code = response.getResponseCode();
  let body = null;
  try { body = JSON.parse(response.getContentText()); } catch (e) { body = null; }
  if (code !== 200) throw new Error(geminiErrorMessage_(code, body));
  const candidate = (body && body.candidates && body.candidates[0]) || {};
  const parts = (candidate.content && candidate.content.parts) || [];
  const text = parts.filter((p) => p && !p.thought && typeof p.text === 'string').map((p) => p.text).join('');
  if (!text.trim()) throw new Error(GEMINI_MESSAGES.empty);
  return text;
}

function geminiErrorMessage_(code, body) {
  const error = (body && body.error) || {};
  const detail = String(error.status || '') + ' ' + String(error.message || '');
  const reasons = (error.details || []).map((d) => String((d && d.reason) || ''));
  if (code === 429) return GEMINI_MESSAGES.quota;
  if (reasons.includes('ACCESS_TOKEN_TYPE_UNSUPPORTED')) return GEMINI_MESSAGES.keyType;
  if (code === 401 || code === 403 || (code === 400 && /api[ _]?key/i.test(detail))) return GEMINI_MESSAGES.badKey;
  if (code === 404) return GEMINI_MESSAGES.model;
  if (code >= 500) return GEMINI_MESSAGES.busy;
  return GEMINI_MESSAGES.other.replace('{code}', code);
}

// ---- Called from the dialogs (google.script.run) ---------------------------

/** Saves the key in the user's private properties. The key is never sent back to a dialog. */
function saveGeminiKey(key) {
  const clean = String(key || '').trim();
  if (!clean) throw new Error(GEMINI_MESSAGES.emptyKey);
  PropertiesService.getUserProperties().setProperty(GEMINI_KEY_PROPERTY, clean);
  return true;
}

function forgetGeminiKey() {
  PropertiesService.getUserProperties().deleteProperty(GEMINI_KEY_PROPERTY);
  return true;
}

function hasGeminiKey_() {
  return !!PropertiesService.getUserProperties().getProperty(GEMINI_KEY_PROPERTY);
}

/** Get suggestions / Update suggestions in Gemini mode: { reply, result, marks }. */
function askGeminiFor(input) {
  const reply = askGemini_(promptFor(input), loadSettings_().geminiModel);
  return Object.assign({ reply }, checkReplyFor(Object.assign({}, input, { reply })));
}
