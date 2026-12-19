/**
 * Shortlist — resume parser (pure: no Google services).
 * Turns the reader's flat line list into jobs, labels and bullets (design §6).
 */

// ---------- Date ranges ----------

const DATE_MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?' +
  '|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const DATE_YEAR = '(?:19|20)\\d{2}';
const DATE_SHORT_YEAR = "['\u2018\u2019]\\d{2}"; // Jun '19
const DATE_SEASON = '(?:spring|summer|fall|autumn|winter)';
// Hyphen, en dash, em dash, and the hyphens and minus sign PDFs produce.
const DATE_DASH = '[-\u2013\u2014\u2010\u2011\u2212]';
const DATE_POINT = '(?:' + DATE_MONTH + '\\s+' + DATE_YEAR +
  '|' + DATE_MONTH + '\\s*' + DATE_SHORT_YEAR +
  '|' + DATE_SEASON + '\\s+' + DATE_YEAR +
  '|q[1-4]\\s+' + DATE_YEAR +
  '|(?:0?[1-9]|1[0-2])[\\/.]' + DATE_YEAR +
  '|' + DATE_YEAR + ')';
const DATE_OPEN = '(?:present|current|now|today|ongoing|pres\\.?|(?:to|till|until)\\s+date)';
const DATE_SEP = '\\s*' + DATE_DASH + '\\s*|\\s+to\\s+';
// Not inside a word, an amount ($2,021) or a longer number run (2015-2017-555).
const DATE_BEFORE = '(?<![\\w$.,/])(?<!\\d' + DATE_DASH + ')';
const DATE_AFTER = '(?![\\w%/])(?!' + DATE_DASH + '\\d)';

const DATE_RANGE_RE = new RegExp(
  DATE_BEFORE + '(' + DATE_POINT + ')(' + DATE_SEP + '|\\s+(?=(?:to|till|until)\\s+date\\b))' +
  '(' + DATE_POINT + '|' + DATE_OPEN + '|\\d{2})' + DATE_AFTER,
  'i'
);
// "Jun – Aug 2019": the start month shares the end's year.
const DATE_MONTH_RANGE_RE = new RegExp(
  DATE_BEFORE + '(' + DATE_MONTH + ')(' + DATE_SEP + ')(' + DATE_MONTH + '(?:\\s+' + DATE_YEAR + '|\\s*' + DATE_SHORT_YEAR + '))' +
  DATE_AFTER,
  'i'
);
const DATE_SEASON_RE = new RegExp(DATE_BEFORE + '(' + DATE_SEASON + '\\s+' + DATE_YEAR + ')' + DATE_AFTER, 'i');

/**
 * Finds the date range on a line ("Jun 2021 – Present", "2018–2021",
 * "Summer 2017"). Single dates like "May 2018" or "in 2021" don't count.
 * @return {{start: string, end: string|null, index: number, length: number}|null}
 */
function findDateRange(text) {
  const range = DATE_RANGE_RE.exec(text || '') || DATE_MONTH_RANGE_RE.exec(text || '');
  if (range) return { start: range[1], end: range[3], index: range.index, length: range[0].length };
  const season = DATE_SEASON_RE.exec(text || '');
  if (season) return { start: season[1], end: null, index: season.index, length: season[0].length };
  return null;
}

// ---------- Text cleanup ----------

const ZERO_WIDTH_RE = /[\u200B-\u200D\u2060\uFEFF]/g;
const SOFT_BREAK_RE = /[\r\n\v\f\u2028\u2029]/g;
// Typed bullet symbols, including the glyphs Word and PDFs produce.
const TYPED_MARKER_RE = /^[•\-–*·▪●○◦■□◆◇►▸‣➢➤✓✔\uF0B7\uF0A7]\s+/;
// Header lines above a job's date line: company, title, location at most.
const MAX_HEADER_BEFORE = 3;

// Removes zero-width characters (Google's templates contain them) and turns
// soft line breaks into spaces.
function cleanText_(text) {
  return String(text || '').replace(ZERO_WIDTH_RE, '').replace(SOFT_BREAK_RE, ' ').trim();
}

// Decoration lines ("ㅡ" in the Swiss template is a Hangul letter used as a
// dash) count as empty, like blank lines.
const DECORATION_RE = /^[\s\p{P}\p{S}\u3161\u3163\u2500-\u257F]*$/u;

function hasContent_(text) {
  return /[\p{L}\p{N}]/u.test(text) && !DECORATION_RE.test(text);
}

function wordCount_(text) {
  return text.split(/\s+/).filter(Boolean).length;
}

/**
 * The key that saved per-job choices (Always keep, Not a job) are matched by.
 * Ignores case, spacing, punctuation, dash style and dates, so editing
 * "2021 – Present" to "2021 – 2026" keeps the choice.
 */
function normalizeHeader(text) {
  let s = cleanText_(text);
  for (let m = findDateRange(s); m; m = findDateRange(s)) {
    s = s.slice(0, m.index) + ' ' + s.slice(m.index + m.length);
  }
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// ---------- Section names ----------

// Short lines made only of these words count as section headings, even in
// Normal text (design §6.1). At least one word must be a head word.
const SECTION_HEADS = ['experience', 'employment', 'history', 'education', 'training', 'skills', 'competencies',
  'qualifications', 'projects', 'summary', 'profile', 'awards', 'honors', 'honours', 'achievements',
  'accomplishments', 'certifications', 'certificates', 'licenses', 'licences', 'coursework', 'languages',
  'volunteer', 'volunteering', 'leadership', 'activities', 'publications', 'research', 'teaching',
  'internships', 'internship', 'affiliations', 'interests'];
const SECTION_MODIFIERS = ['work', 'professional', 'relevant', 'technical', 'career', 'additional', 'key', 'core',
  'selected', 'other'];
// Jobs under these sections start as Not a job.
const NOT_A_JOB_SECTIONS = ['education', 'training', 'coursework', 'certifications', 'certification', 'certificates',
  'licenses', 'license', 'licences', 'awards', 'award', 'honors', 'honours', 'qualifications', 'competencies',
  'affiliations', 'languages', 'skills'];

function sectionWords_(text) {
  return text.toLowerCase().replace(/:\s*$/, '').split(/[^\p{L}]+/u).filter((w) => w && w !== 'and');
}

function isSectionName_(text) {
  const words = sectionWords_(text);
  return wordCount_(text) <= 4 && words.length > 0 &&
    words.every((w) => SECTION_HEADS.includes(w) || SECTION_MODIFIERS.includes(w)) &&
    words.some((w) => SECTION_HEADS.includes(w));
}

function isNotAJobSection_(text) {
  return sectionWords_(text || '').some((w) => NOT_A_JOB_SECTIONS.includes(w));
}

// ---------- Parser ----------

/**
 * Groups the reader's lines into jobs, labels and bullets (design §6.1).
 * @param {Array<{i, type, text, heading, container, inlineFormatting}>} lines
 * @param {{locked?: string[], ignored?: string[], included?: string[]}} prefs  header keys
 * @return {{jobs: Array, ignored: Array<{header, key, auto}>}}
 */
function parseResume(lines, prefs) {
  prefs = prefs || {};
  const locked = prefs.locked || [];
  const ignoredKeys = prefs.ignored || [];
  const included = prefs.included || [];
  const info = classifyLines_(lines);
  const n = info.length;
  const claimed = new Array(n).fill(false);

  // 1. Each anchor (date line) collects its header lines.
  const drafts = [];
  let section = '';
  for (let a = 0; a < n; a++) {
    if (info[a].section) section = info[a].text;
    if (!info[a].anchor) continue;

    // A blank line ends the header, so the job before keeps its last lines.
    const before = [];
    for (let k = a - 1; k >= 0 && before.length < MAX_HEADER_BEFORE; k--) {
      if (info[k].empty || claimed[k] || !info[k].headerLike) break;
      before.unshift(k);
    }
    // Lines right under the job above's last bullet stay with that job when
    // they look like "Tools: Excel, SQL", or are plain above a bold line.
    const underBullet = before.length > 0 && before[0] > 0 && info[before[0] - 1].list;
    // The bold line must be a header line, not the date line itself, so a
    // plain company line above a bold "Title, 2018 – 2021" line stays.
    while (underBullet && before.length && trailsJobAbove_(info[before[0]], before.length > 1 ? info[before[1]] : null)) {
      before.shift();
    }

    let stop = a + 1;
    while (stop < n && !info[stop].section && !info[stop].anchor) stop++;
    let firstList = -1;
    for (let k = a + 1; k < stop; k++) if (info[k].list) { firstList = k; break; }

    const after = [];
    if (firstList !== -1) {
      // Every non-list line between the date and the first bullet is header.
      for (let k = a + 1; k < firstList; k++) if (!info[k].empty) after.push(k);
    } else {
      // No bullets: take heading-styled lines, plus one short line when the
      // header has nothing before the date (the company line in "date first").
      let plainTaken = 0;
      for (let k = a + 1; k < stop; k++) {
        if (info[k].empty) continue;
        if (!info[k].headerLike) break;
        if (info[k].styled) { after.push(k); continue; }
        if (before.length === 0 && plainTaken === 0) { after.push(k); plainTaken++; continue; }
        break;
      }
    }

    const headerLines = before.concat([a], after);
    headerLines.forEach((k) => { claimed[k] = true; });
    drafts.push({ headerLines, isListJob: firstList !== -1, section });
  }

  // 2. Bodies run from the header to the next claimed line or section.
  const jobs = [];
  const ignored = [];
  const taken = new Array(n).fill(false); // lines of jobs, and of entries the user marked Not a job
  drafts.forEach((d) => {
    const last = d.headerLines[d.headerLines.length - 1];
    const body = [];
    for (let k = last + 1; k < n && !info[k].section && !claimed[k]; k++) {
      if (!info[k].empty) body.push(k);
    }

    const bullets = [];
    const labels = [];
    const extra = [];
    if (d.isListJob) {
      const lastList = body.filter((k) => info[k].list).pop();
      // Lines right under the last bullet go with the job if it's removed.
      for (let k = lastList + 1; k < n && !info[k].empty && !info[k].list && !info[k].section && !claimed[k] &&
        info[k].container === info[lastList].container; k++) {
        extra.push(k);
      }
      let label = null;
      body.filter((k) => k <= lastList).forEach((k) => {
        if (info[k].list) {
          bullets.push(makeBullet_(info[k], ''));
          if (label) label.members.push(bullets.length - 1);
        } else {
          label = { k, i: info[k].i, text: info[k].text, members: [] };
          labels.push(label);
        }
      });
    } else {
      body.forEach((k) => {
        const m = TYPED_MARKER_RE.exec(info[k].text);
        bullets.push(makeBullet_(info[k], m ? m[0] : ''));
      });
    }

    const header = d.headerLines.map((k) => info[k].text).join(' · ');
    const key = normalizeHeader(header);
    const own = d.headerLines.concat(bullets.map((b) => b.k), labels.map((l) => l.k), extra);
    if (ignoredKeys.includes(key)) {
      ignored.push({ header, key, auto: false });
      own.forEach((k) => { taken[k] = true; });
      return;
    }
    // Under Education and similar sections, only a saved "this is a job" keeps
    // it. Otherwise it stays in the background text.
    const underNotAJob = isNotAJobSection_(d.section);
    if (underNotAJob && !included.includes(key)) {
      ignored.push({ header, key, auto: true });
      return;
    }

    own.forEach((k) => { taken[k] = true; });
    const containers = new Set(own.map((k) => info[k].container));
    const lastLine = Math.max.apply(null, own);
    const next = info[lastLine + 1];
    jobs.push({
      header,
      key,
      locked: locked.includes(key),
      included: underNotAJob,
      removable: containers.size === 1,
      headerLines: d.headerLines.map((k) => info[k].i),
      labels,
      bullets,
      extraLines: extra.map((k) => info[k].i),
      // Shown to the AI under the job (no contact lines), so "Tools: dbt" isn't called a gap.
      extras: extra.map((k) => info[k].text).filter((t) => !isPrivateLine_(t)),
      trailingBlank: next && next.blank && next.container === info[lastLine].container ? next.i : null,
    });
  });

  // 3. Positional IDs, assigned on every scan.
  return {
    background: backgroundSections_(info, taken),
    jobs: jobs.map((job, j) => {
      const id = 'J' + (j + 1);
      const bullets = job.bullets.map((b, m) => ({
        id: id + '.B' + (m + 1), text: b.text, marker: b.marker, i: b.i, hasInlineFormatting: b.hasInlineFormatting,
      }));
      return Object.assign({}, job, {
        id,
        bullets,
        labels: job.labels.map((l) => ({ i: l.i, text: l.text, bulletIds: l.members.map((m) => bullets[m].id) })),
      });
    }),
    ignored,
  };
}

// The rest of the resume (Summary, Education, Skills…), by section, for the
// AI to read but not change (Phase 2 review issue 7). Left out: lines before
// the first section (the name and contact details), lines in a Title-styled
// section, lines with an email, phone number or link, and lines of jobs or of
// entries the user marked Not a job.
// Contact details never go to the AI: emails, phone numbers (9+ digits, or
// 555-0199), links and bare domains, @handles, street addresses and "ST 12345".
const PRIVATE_LINE_RE = new RegExp([
  '[^\\s@]+@[^\\s@]+\\.[^\\s@]+',
  '(?:\\+?\\d[\\s().\\-–]*){9,}',
  '\\b\\d{3}[.\\-–]\\d{4}\\b',
  'https?:\\/\\/', '\\bwww\\.',
  '\\b[\\w-]+\\.(?:com|org|io|dev|me|co|ai|app)\\b',
  '[\\w-]+\\.[a-z]{2,}\\/\\S',
  '(?:^|\\s)@\\w{2,}',
].join('|'), 'i');
// Case matters here, so "to 10000" isn't taken for "TX 78701".
const PRIVATE_ADDRESS_RE = /\b\d+\s+(?:[\w.']+\s+){0,4}(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Way|Court|Ct|Place|Pl)\b|\b[A-Z]{2}\s+\d{5}(?:-\d{4})?\b/;
const CONTACT_HEADING_RE = /\b(?:contact|personal\s+(?:details|information|info))\b/i;
function isPrivateLine_(text) { return PRIVATE_LINE_RE.test(text) || PRIVATE_ADDRESS_RE.test(text); }
function squash_(text) { return String(text).replace(/\s+/g, ' ').trim().toLowerCase(); }

function backgroundSections_(info, taken) {
  // The name (the first line) can be styled like a section heading, with the
  // address under it; so can a Contact section in a sidebar. Neither is sent.
  const first = info.find((x) => !x.empty);
  const name = first && !isSectionName_(first.text) ? squash_(first.text) : null;
  const sections = [];
  let current = null;
  info.forEach((x, k) => {
    if (x.section) {
      const skip = x.titleLike || squash_(x.text) === name || CONTACT_HEADING_RE.test(x.text);
      current = skip ? null : { heading: x.text, lines: [] };
      if (current) sections.push(current);
      return;
    }
    if (!current || x.empty || taken[k] || isPrivateLine_(x.text)) return;
    current.lines.push((x.list ? '- ' : '') + x.text);
  });
  return sections.filter((sec) => sec.lines.length);
}

function makeBullet_(line, marker) {
  return {
    k: line.k,
    text: line.text.slice(marker.length),
    marker,
    i: line.i,
    hasInlineFormatting: !!line.inlineFormatting,
  };
}

// Works out what each line is: empty, list item, job anchor (date line),
// section heading, or a line that could be part of a job header.
function classifyLines_(lines) {
  const info = lines.map((l, k) => {
    const text = cleanText_(l.text);
    const list = l.type === 'listItem';
    const heading = l.heading || 'NORMAL';
    const marker = !list && TYPED_MARKER_RE.test(text);
    const empty = !hasContent_(text);
    const titleLike = heading === 'TITLE' || heading === 'SUBTITLE';
    return {
      k,
      i: l.i === undefined ? k : l.i,
      text,
      list,
      heading,
      level: (/^HEADING([1-6])$/.exec(heading) || [])[1] || null,
      styled: heading !== 'NORMAL',
      titleLike,
      marker,
      empty,
      blank: text === '',
      container: l.container,
      inlineFormatting: l.inlineFormatting,
      bold: l.bold || null,
      anchor: !list && !empty && !marker && !titleLike && !!findDateRange(text) &&
        (heading !== 'NORMAL' || wordCount_(text) <= 12),
    };
  });

  // Section style: the shallowest heading level used on two or more lines,
  // not counting date lines or lines in a job header: right next to one, or
  // just above one (a company line above a title line), unless it names a
  // section.
  const counts = {};
  info.forEach((x, k) => {
    if (!x.level || x.empty || x.list || findDateRange(x.text)) return;
    if (nextToAnchor_(info, k)) return;
    if (!isSectionName_(x.text) && aboveAnchor_(info, k)) return;
    counts[x.level] = (counts[x.level] || 0) + 1;
  });
  const sectionLevel = Object.keys(counts).filter((lv) => counts[lv] >= 2).sort()[0] || null;

  info.forEach((x, k) => {
    x.section = !x.list && !x.empty && !x.anchor &&
      (x.titleLike || (sectionLevel !== null && x.level === sectionLevel) ||
        (isSectionName_(x.text) && !isListLabel_(info, k)));
    x.headerLike = !x.list && !x.empty && !x.section && !x.anchor && !x.marker &&
      (x.styled || (wordCount_(x.text) <= 8 && !/\.$/.test(x.text)));
  });
  return info;
}

// "Key projects:" between two bullets is a label inside a job (design §6.1),
// not a section. "Skills:" or "Education:" there still starts a section, so a
// skills list never becomes part of the job above it.
function isListLabel_(info, k) {
  if (!/:\s*$/.test(info[k].text) || isNotAJobSection_(info[k].text)) return false;
  let before = false;
  let after = false;
  for (let j = k - 1; j >= 0; j--) if (!info[j].empty) { before = info[j].list; break; }
  for (let j = k + 1; j < info.length; j++) if (!info[j].empty) { after = info[j].list; break; }
  return before && after;
}

// A line in the header of the job below: "Tools: Excel, SQL", or a plain line
// above a bold one (the next company line).
function trailsJobAbove_(line, below) {
  if (/^[^:]{1,30}:\s+\S/.test(line.text)) return true;
  return !!below && !line.styled && !below.styled && line.bold === 'none' && below.bold === 'all';
}

// A date line comes within the next few lines, with no blank line or bullet
// between.
function aboveAnchor_(info, k) {
  for (let j = k + 1; j < info.length && j <= k + MAX_HEADER_BEFORE; j++) {
    if (info[j].empty || info[j].list) return false;
    if (info[j].anchor) return true;
  }
  return false;
}

function nextToAnchor_(info, k) {
  let before = false;
  let after = false;
  for (let j = k - 1; j >= 0; j--) if (!info[j].empty) { before = info[j].anchor; break; }
  for (let j = k + 1; j < info.length; j++) if (!info[j].empty) { after = info[j].anchor; break; }
  return before || after;
}
