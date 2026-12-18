/**
 * Shortlist — resume parser (pure: no Google services).
 * Turns the reader's flat line list into jobs, labels and bullets (design §6).
 */

// ---------- Date ranges ----------

const DATE_MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?' +
  '|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const DATE_YEAR = '(?:19|20)\\d{2}';
const DATE_SEASON = '(?:spring|summer|fall|autumn|winter)';
const DATE_POINT = '(?:' + DATE_MONTH + '\\s+' + DATE_YEAR +
  '|' + DATE_SEASON + '\\s+' + DATE_YEAR +
  '|(?:0?[1-9]|1[0-2])\\/' + DATE_YEAR +
  '|' + DATE_YEAR + ')';
const DATE_OPEN = '(?:present|current|now|today|ongoing)';
// Not inside a word, an amount ($2,021) or a longer number run (2015-2017-555).
const DATE_BEFORE = '(?<![\\w$.,/])(?<!\\d[-–—])';
const DATE_AFTER = '(?![\\w%/])(?![-–—]\\d)';

const DATE_RANGE_RE = new RegExp(
  DATE_BEFORE + '(' + DATE_POINT + ')(\\s*[-–—]\\s*|\\s+to\\s+)(' + DATE_POINT + '|' + DATE_OPEN + '|\\d{2})' + DATE_AFTER,
  'i'
);
const DATE_SEASON_RE = new RegExp(DATE_BEFORE + '(' + DATE_SEASON + '\\s+' + DATE_YEAR + ')' + DATE_AFTER, 'i');

/**
 * Finds the date range on a line ("Jun 2021 – Present", "2018–2021",
 * "Summer 2017"). Single dates like "May 2018" or "in 2021" don't count.
 * @return {{start: string, end: string|null, index: number, length: number}|null}
 */
function findDateRange(text) {
  const range = DATE_RANGE_RE.exec(text || '');
  if (range) return { start: range[1], end: range[3], index: range.index, length: range[0].length };
  const season = DATE_SEASON_RE.exec(text || '');
  if (season) return { start: season[1], end: null, index: season.index, length: season[0].length };
  return null;
}
