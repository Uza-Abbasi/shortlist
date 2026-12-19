/**
 * Shortlist — settings model (pure: no Google services).
 * Settings.js stores this object in the user's private UserProperties.
 */

const DATE_FORMATS = ['year', 'monthYear', 'full', 'sortable'];

/** Fills in defaults for anything missing or invalid (design §3.1). */
function normalizeSettings(raw) {
  const s = isObject_(raw) ? raw : {};
  const f = isObject_(s.fileName) ? s.fileName : {};
  const p = isObject_(s.prefs) ? s.prefs : {};
  return {
    resumeId: typeof s.resumeId === 'string' ? s.resumeId : '',
    level: Number(s.level) === 1 ? 1 : 2,
    fileName: {
      base: typeof f.base === 'string' ? f.base.trim() : '',
      includeCompany: f.includeCompany !== false,
      includeRole: f.includeRole === true,
      includeDate: f.includeDate === true,
      dateFormat: DATE_FORMATS.includes(f.dateFormat) ? f.dateFormat : 'full',
    },
    folderId: typeof s.folderId === 'string' ? s.folderId : '',
    aiMode: s.aiMode === 'gemini' ? 'gemini' : 'paste',
    geminiModel: s.geminiModel === 'thorough' ? 'thorough' : 'fast',
    prefs: { locked: keyList_(p.locked), ignored: keyList_(p.ignored), included: keyList_(p.included) },
  };
}

/**
 * The scan screen's checkboxes → saved per-job choices.
 * @param {Array<{key: string, auto: boolean, keep: boolean, notJob: boolean}>} rows
 *   auto: the parser set the job aside because of its section (Education…)
 */
function prefsFromChoices(rows) {
  const prefs = { locked: [], ignored: [], included: [] };
  (rows || []).forEach((r) => {
    if (!r || !r.key) return;
    if (r.keep && !r.notJob) prefs.locked.push(r.key);
    if (r.notJob && !r.auto) prefs.ignored.push(r.key);
    if (!r.notJob && r.auto) prefs.included.push(r.key);
  });
  return prefs;
}

function keyList_(value) {
  return Array.isArray(value) ? value.filter((k) => typeof k === 'string' && k) : [];
}

function isObject_(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
