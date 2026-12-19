/**
 * Shortlist — file namer (pure: no Google services).
 * Names the tailored Doc and PDF from the Settings choices (design §3.1),
 * e.g. "Jordan Lee Resume – Adventure Works – 12.18.2026".
 */

const NAME_SEPARATOR = ' – ';

/**
 * @param {{base: string, company?: string, role?: string, includeCompany: boolean,
 *          includeRole: boolean, dateFormat: null|'year'|'monthYear'|'full'|'sortable', date: Date}} o
 * @return {string}
 */
function buildFileName(o) {
  const parts = [tidyNamePart_(o.base) || 'Resume'];
  if (o.includeCompany && tidyNamePart_(o.company)) parts.push(tidyNamePart_(o.company));
  if (o.includeRole && tidyNamePart_(o.role)) parts.push(tidyNamePart_(o.role));
  if (o.dateFormat) parts.push(formatNameDate_(o.date, o.dateFormat));
  return parts.join(NAME_SEPARATOR);
}

/** Adds " (2)", " (3)"… until the name isn't one already in the folder. */
function dedupeName(name, existingNames) {
  const taken = new Set(existingNames || []);
  if (!taken.has(name)) return name;
  for (let n = 2; ; n++) {
    const candidate = name + ' (' + n + ')';
    if (!taken.has(candidate)) return candidate;
  }
}

/** The suggested base name: the resume's first line (usually the name) + " Resume". */
function suggestBaseName(firstLine) {
  const line = tidyNamePart_(firstLine);
  // Credentials after a comma ("JANE DOE, CPA") keep their capitals.
  const comma = line.indexOf(',');
  let name = comma === -1 ? line : line.slice(0, comma);
  if (name && name === name.toUpperCase() && name !== name.toLowerCase()) {
    name = name.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (m, pre, letter) => pre + letter.toUpperCase());
  }
  const s = (name + (comma === -1 ? '' : line.slice(comma))).trim();
  if (!s) return 'Resume';
  const plain = s.normalize('NFD').replace(/\p{M}/gu, '');
  return /\bresume$/i.test(plain) ? s : s + ' Resume';
}

function formatNameDate_(date, format) {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  if (format === 'year') return year;
  if (format === 'monthYear') return month + '.' + year;
  if (format === 'sortable') return year + '-' + month + '-' + day;
  return month + '.' + day + '.' + year;
}

// Removes zero-width characters and collapses spaces and line breaks.
function tidyNamePart_(value) {
  return String(value || '').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
}
