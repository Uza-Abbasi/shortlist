/**
 * Shortlist — links (pure: no Google services).
 */

/** The Doc or folder ID in a pasted Google link (or a bare ID); '' if none. */
function idFromLink(text) {
  const s = String(text || '').trim();
  const m = /\/d\/([\w-]{25,})/.exec(s) || /\/folders\/([\w-]{25,})/.exec(s) || /[?&]id=([\w-]{25,})/.exec(s);
  if (m) return m[1];
  return /^[\w-]{25,}$/.test(s) ? s : '';
}
