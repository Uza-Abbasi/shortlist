/**
 * Shortlist — answer checker (pure: no Google services).
 * Reads the AI's reply, enforces the level and protections, and flags risky
 * rewrites (design §8). Whatever the AI says, only allowed changes get through.
 */

const REPLY_KEYS = ['jobs', 'bullets', 'add', 'gaps', 'cut_first'];
const CURLY_DOUBLE_QUOTES_RE = /[\u201C\u201D\u201E\u201F\u2033]/g;

/**
 * @param {string} replyText  the AI's reply, pasted or from Gemini
 * @param {object} model      from parseResume
 * @param {{level: number, notes?: Array<{requirement: string, note: string}>}} opts
 * @return {{ok: false, reason: 'empty'|'unreadable'} |
 *          {ok: true, jobs, bullets, adds, gaps, cutFirst, warnings}}
 */
function checkAnswer(replyText, model, opts) {
  const text = String(replyText || '');
  if (!text.trim()) return { ok: false, reason: 'empty' };
  const raw = extractReplyJson_(text);
  if (!raw) return { ok: false, reason: 'unreadable' };

  const result = { ok: true, jobs: {}, bullets: {}, adds: [], gaps: [], cutFirst: [], warnings: [] };
  model.jobs.forEach((job) => {
    result.jobs[job.id] = { action: 'keep', reason: '' };
    job.bullets.forEach((b) => {
      result.bullets[b.id] = { action: 'keep', text: '', reason: '', flags: [] };
    });
  });

  const seen = {};
  asArray_(raw.bullets).forEach((s) => {
    const id = String((s && s.id) || '').trim();
    if (!result.bullets[id] || seen[id]) return;
    seen[id] = true;
    result.bullets[id] = {
      action: String(s.action || 'keep').trim().toLowerCase(),
      text: String(s.text || '').trim(),
      reason: String(s.reason || '').trim(),
      flags: [],
    };
  });
  return result;
}

function asArray_(value) {
  return Array.isArray(value) ? value : [];
}

// ---------- Reading the reply ----------

// Finds the first JSON object in the reply that looks like an answer. Tries the
// text as written first, then with curly double quotes straightened (some chat
// apps "smarten" the quotes of the whole reply).
function extractReplyJson_(text) {
  const variants = [text, text.replace(CURLY_DOUBLE_QUOTES_RE, '"')];
  for (const v of variants) {
    for (let start = v.indexOf('{'); start !== -1; start = v.indexOf('{', start + 1)) {
      const chunk = balancedObject_(v, start);
      if (!chunk) continue; // never closes from here; try the next {
      const obj = parseJson_(removeTrailingCommas_(chunk));
      if (obj && isReplyShape_(obj)) return obj;
    }
  }
  return null;
}

// The text from an opening { to its matching }, skipping braces inside strings.
function balancedObject_(s, start) {
  let depth = 0;
  let inString = false;
  for (let k = start; k < s.length; k++) {
    const c = s[k];
    if (inString) {
      if (c === '\\') k++;
      else if (c === '"') inString = false;
    } else if (c === '"') {
      inString = true;
    } else if (c === '{') {
      depth++;
    } else if (c === '}') {
      depth--;
      if (depth === 0) return s.slice(start, k + 1);
    }
  }
  return null;
}

// Drops a comma that comes right before } or ], outside strings.
function removeTrailingCommas_(s) {
  let out = '';
  let inString = false;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (inString) {
      out += c;
      if (c === '\\') { out += s[k + 1] || ''; k++; } else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    if (c === ',') {
      let j = k + 1;
      while (j < s.length && /\s/.test(s[j])) j++;
      if (s[j] === '}' || s[j] === ']') continue;
    }
    out += c;
  }
  return out;
}

function parseJson_(s) {
  try {
    return JSON.parse(s);
  } catch (e) {
    return null;
  }
}

function isReplyShape_(obj) {
  return obj !== null && typeof obj === 'object' && !Array.isArray(obj) &&
    REPLY_KEYS.some((key) => Array.isArray(obj[key]));
}
