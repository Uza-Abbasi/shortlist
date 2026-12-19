/**
 * Shortlist — answer checker (pure: no Google services).
 * Reads the AI's reply, enforces the level and protections, and flags risky
 * rewrites (design §8). Whatever the AI says, only allowed changes get through.
 */

const REPLY_KEYS = ['jobs', 'bullets', 'add', 'gaps', 'cut_first'];
const CURLY_DOUBLE_QUOTES_RE = /[\u201C\u201D\u201E\u201F\u2033]/g;

// Numbers as written, with their qualifiers: optional ~ and $, digits with ,
// or ., an optional %, K, M, B or x, and an optional +.
const NUMBER_TOKEN_RE = /~?\$?\d+(?:[.,]\d+)*(?:%|[KkMmBbx](?![A-Za-z]))?\+?/g;
// Verbs that claim a bigger role (design §8.6), in past, present and -ing
// form, since the AI matches the person's tense.
const STRONG_ROLE_VERBS = ['led', 'lead', 'leading', 'owned', 'own', 'owning', 'managed', 'manage', 'managing',
  'directed', 'direct', 'directing', 'headed', 'head', 'heading', 'spearheaded', 'spearhead', 'spearheading',
  'drove', 'drive', 'driving', 'ran', 'run', 'running', 'oversaw', 'oversee', 'overseeing',
  'championed', 'champion', 'championing', 'architected', 'architect', 'architecting',
  'orchestrated', 'orchestrate', 'orchestrating', 'pioneered', 'pioneer', 'pioneering',
  'supervised', 'supervise', 'supervising', 'founded', 'founding'];
// Words from rule 1 that keep a role modest ("Supported", "Assisted with",
// "Co-led"). Dropping one makes the role sound bigger.
const HEDGE_STEMS = ['support', 'assist', 'conduct', 'contribut', 'help', 'participat'];
const CO_PREFIX_RE = /(^|[^\p{L}])co-\p{L}/iu;
const LONGER_LIMIT = 1.3;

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

  const jobsById = {};
  const bulletsById = {};
  model.jobs.forEach((job) => {
    jobsById[job.id] = job;
    job.bullets.forEach((b) => { bulletsById[b.id] = { bullet: b, job }; });
  });
  const knownBullets = (obj) => entries_(obj.bullets).filter((s) => bulletsById[idOf_(s && s.id)]).length;
  const knownIds = (obj) => knownBullets(obj) + entries_(obj.jobs).filter((s) => jobsById[idOf_(s && s.id)]).length;

  // Of the JSON blocks in the reply, use the one about this resume (a reply
  // may repeat the REPLY FORMAT template first). It must mention at least one
  // bullet: rule 3 asks for every bullet, and without them every earlier
  // approval would be lost.
  const raw = extractReplyJson_(text, knownIds);
  if (!raw) return { ok: false, reason: 'unreadable' };
  if (Object.keys(bulletsById).length && !knownBullets(raw)) return { ok: false, reason: 'unreadable' };

  const level = opts && Number(opts.level) === 2 ? 2 : 1; // Settings stores it as text; unknown means bullets only
  const notes = ((opts && opts.notes) || []).filter((n) => n && String(n.note || '').trim());

  const result = { ok: true, jobs: {}, bullets: {}, adds: [], gaps: [], cutFirst: [], warnings: [] };
  const warn = (message) => result.warnings.push(message);

  // Jobs: every job starts as keep; a removal stands only where it's allowed.
  model.jobs.forEach((job) => { result.jobs[job.id] = { action: 'keep', reason: '' }; });
  const seenJobs = {};
  entries_(raw.jobs).forEach((s) => {
    const id = idOf_(s && s.id);
    if (!id) return warn('The AI listed a job without an ID, so it was ignored.');
    if (!jobsById[id]) return warn('The AI mentioned job ' + id + ', which isn\'t in your resume, so it was ignored.');
    if (seenJobs[id]) return warn('The AI mentioned job ' + id + ' twice; its first suggestion was used.');
    seenJobs[id] = true;
    if (String(s.action || '').trim().toLowerCase() !== 'remove') return;
    const job = jobsById[id];
    if (level === 1) return warn('The AI suggested removing job ' + id + ', but this application only changes bullets.');
    if (job.locked) return warn('The AI suggested removing job ' + id + ', which is set to always keep.');
    if (!job.removable) return warn('The AI suggested removing job ' + id + ', which Shortlist can\'t remove from this layout, so it is kept.');
    result.jobs[id] = { action: 'remove', reason: String(s.reason || '').trim() };
  });

  // Bullets: first mention wins; anything unclear stays as keep.
  const seenBullets = {};
  entries_(raw.bullets).forEach((s) => {
    const id = idOf_(s && s.id);
    if (!id) return warn('The AI listed a bullet without an ID, so it was ignored.');
    if (!bulletsById[id]) return warn('The AI mentioned bullet ' + id + ', which isn\'t in your resume, so it was ignored.');
    if (seenBullets[id]) return warn('The AI mentioned bullet ' + id + ' twice; its first suggestion was used.');
    seenBullets[id] = true;
    const original = bulletsById[id].bullet.text;
    const reason = String(s.reason || '').trim();
    let action = String(s.action || '').trim().toLowerCase();
    let newText = action === 'rewrite' ? matchEnding_(cleanSuggestion_(s.text), endsWithPeriod_(original)) : '';
    if (!['keep', 'rewrite', 'remove'].includes(action)) {
      warn('The AI gave bullet ' + id + ' an unknown action ("' + action + '"), so it is kept.');
      action = 'keep';
    } else if (action === 'rewrite' && !/[\p{L}\p{N}]/u.test(newText)) {
      warn('The AI suggested rewriting bullet ' + id + ' without new text, so it is kept.');
      action = 'keep';
    } else if (action === 'rewrite' && newText === original) {
      action = 'keep';
    }
    if (action !== 'rewrite') newText = '';
    const bullet = bulletsById[id].bullet;
    result.bullets[id] = { action, text: newText, reason, flags: action === 'rewrite' ? rewriteFlags_(bullet, newText) : [] };
  });
  Object.keys(bulletsById).forEach((id) => {
    if (!seenBullets[id]) result.bullets[id] = { action: 'keep', text: '', reason: '', flags: ['skipped'] };
  });

  // Adds: only from the person's notes, under a job that exists.
  asArray_(raw.add).forEach((s) => {
    if (!notes.length) return;
    const job = idOf_(s && s.job);
    if (!jobsById[job]) return warn('The AI suggested a new bullet for job ' + job + ', which isn\'t in your resume, so it was ignored.');
    let addText = cleanSuggestion_(s.text);
    if (!addText) return;
    const bullets = jobsById[job].bullets;
    // A new bullet copies the look of the job's last bullet, so a job with none can't take one.
    if (!bullets.length) return warn('The AI suggested a new bullet for "' + jobsById[job].header + '", but that job has no bullets to copy the look from, so it was left out. Add it in the Doc by hand if you want it.');
    addText = matchEnding_(addText, bullets.filter((b) => endsWithPeriod_(b.text)).length > bullets.length / 2);
    const source = notes.map((n) => n.note).concat(bullets.map((b) => b.text)).join(' ');
    const flags = newNumbers_(source, addText) ? ['new-number'] : [];
    result.adds.push({ job, text: addText, reason: String(s.reason || '').trim(), flags });
  });

  // Gaps: up to 5, each with a requirement.
  result.gaps = asArray_(raw.gaps)
    .map((g) => ({ requirement: String((g && g.requirement) || '').trim(), reason: String((g && g.reason) || '').trim() }))
    .filter((g) => g.requirement)
    .slice(0, 5);

  // Cut first: kept items that may still be removed, each once.
  asArray_(raw.cut_first).forEach((value) => {
    const id = idOf_(value);
    if (result.cutFirst.includes(id)) return;
    if (jobsById[id]) {
      const job = jobsById[id];
      if (level === 1 || job.locked || !job.removable || result.jobs[id].action === 'remove') return;
    } else if (bulletsById[id]) {
      if (result.bullets[id].action === 'remove' || result.jobs[bulletsById[id].job.id].action === 'remove') return;
    } else {
      return;
    }
    result.cutFirst.push(id);
  });

  return result;
}

// ---------- Quality checks ----------

// Flags for a rewrite, in a fixed order: new-number, number-changed,
// stronger-role, longer, formatting.
function rewriteFlags_(bullet, newText) {
  const flags = [];
  if (newNumbers_(bullet.text, newText)) flags.push('new-number');
  if (newNumbers_(newText, bullet.text)) flags.push('number-changed');
  if ((startsStrong_(newText) && !startsStrong_(bullet.text)) || dropsHedge_(bullet.text, newText)) {
    flags.push('stronger-role');
  }
  if (newText.length > bullet.text.length * LONGER_LIMIT) flags.push('longer');
  if (bullet.hasInlineFormatting) flags.push('formatting');
  return flags;
}

// True if `text` has a number, as written, that `source` doesn't.
function newNumbers_(source, text) {
  const known = source.match(NUMBER_TOKEN_RE) || [];
  return (text.match(NUMBER_TOKEN_RE) || []).some((n) => !known.includes(n));
}

// True if the first word, or any part of a hyphenated first word ("Co-led"),
// is a strong-role verb.
function startsStrong_(text) {
  const m = /\p{L}+(?:-\p{L}+)*/u.exec(text);
  return !!m && m[0].toLowerCase().split('-').some((part) => STRONG_ROLE_VERBS.includes(part));
}

// True if the original has a modest word from rule 1 that the rewrite drops.
function dropsHedge_(original, newText) {
  const words = (t) => t.toLowerCase().match(/\p{L}+/gu) || [];
  const before = words(original);
  const after = words(newText);
  const has = (list, stem) => list.some((w) => w.startsWith(stem));
  if (HEDGE_STEMS.some((stem) => has(before, stem) && !has(after, stem))) return true;
  return CO_PREFIX_RE.test(original) && !CO_PREFIX_RE.test(newText);
}

function endsWithPeriod_(text) {
  return /\.\s*$/.test(text);
}

// Adds or removes a final period so the text ends like the person's bullets.
function matchEnding_(text, wantPeriod) {
  const bare = text.replace(/\.\s*$/, '');
  return wantPeriod ? bare + '.' : bare;
}

// IDs as the AI may write them: "[J1.B3]", "j1.b3", "J1. B3", "J1 B3", or an
// object with an id.
function idOf_(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) value = value.id;
  const s = String(value === undefined || value === null ? '' : value).replace(/[[\]()\s]/g, '').toUpperCase();
  const m = /^J(\d+)\.?B(\d+)$/.exec(s);
  return m ? 'J' + m[1] + '.B' + m[2] : s;
}

// Suggested text, trimmed, without a bullet symbol the AI may have typed.
// The AI's new text, without an ID it echoed ("[J1.B4] ", "J1.B4: "), a typed
// bullet marker, or markdown emphasis (**bold**, __bold__, *italic*).
function cleanSuggestion_(value) {
  return String(value || '').trim()
    .replace(/^[[(]?J\d+(?:\.?B\d+)?[\])]?\s*[:\-–—]?\s+/i, '')
    .replace(/^[•\-–*·▪]\s+/, '')
    .replace(/\*\*(?=\S)([^*]*?\S)\*\*/g, '$1')
    .replace(/__(?=\S)([^_]*?\S)__/g, '$1')
    .replace(/(^|[^\w*])\*(?=\S)([^*]*?\S)\*(?![\w*])/g, '$1$2')
    .trim();
}

function asArray_(value) {
  return Array.isArray(value) ? value : [];
}

function isPlainObject_(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// The jobs or bullets list, also when the AI wrote it as an object keyed by
// ID: {"J1.B1": {"action": "keep"}, "J1.B2": "remove"}.
function entries_(value) {
  if (Array.isArray(value)) return value;
  if (!isPlainObject_(value)) return [];
  return Object.keys(value).map((key) => {
    const v = value[key];
    return isPlainObject_(v) ? Object.assign({}, v, { id: v.id || key }) : { id: key, action: v };
  });
}

// ---------- Reading the reply ----------

// Finds the JSON objects in the reply that look like an answer and returns the
// one with the highest score (the first, on a tie). Tries the text as written
// first, then with curly double quotes straightened (some chat apps "smarten"
// the quotes of the whole reply): first only those where JSON puts its quotes,
// so curly quotes inside the text stay, then all of them.
function extractReplyJson_(text, score) {
  const variants = [text, straightenJsonQuotes_(text), text.replace(CURLY_DOUBLE_QUOTES_RE, '"')]
    .filter((v, k, all) => all.indexOf(v) === k);
  for (const v of variants) {
    let best = null;
    let bestScore = -1;
    for (let start = v.indexOf('{'); start !== -1; start = v.indexOf('{', start + 1)) {
      const chunk = balancedObject_(v, start);
      if (!chunk) continue; // never closes from here; try the next {
      const obj = parseJson_(removeTrailingCommas_(chunk));
      if (!obj || !isReplyShape_(obj)) continue;
      const points = score(obj);
      if (points > bestScore) { best = obj; bestScore = points; }
      start += chunk.length - 1; // skip the objects inside this one
    }
    if (best) return best;
  }
  return null;
}

// A curly double quote becomes straight where it opens or closes a JSON
// string: after { [ , or :, or before : , } or ] (spaces between allowed).
function straightenJsonQuotes_(text) {
  const near = (k, step) => {
    let j = k + step;
    while (j >= 0 && j < text.length && /\s/.test(text[j])) j += step;
    return text[j] || '';
  };
  return text.replace(CURLY_DOUBLE_QUOTES_RE, (q, k) => {
    const b = near(k, -1);
    const a = near(k, 1);
    return (b && '{[,:'.includes(b)) || (a && ':,}]'.includes(a)) ? '"' : q;
  });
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
  return isPlainObject_(obj) &&
    (REPLY_KEYS.some((key) => Array.isArray(obj[key])) || isPlainObject_(obj.jobs) || isPlainObject_(obj.bullets));
}
