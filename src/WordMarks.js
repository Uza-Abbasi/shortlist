/**
 * Shortlist — added-word marks (pure: no Google services).
 * Marks the words in the AI's new text that aren't in the source, so the
 * review screen can highlight small added claims (design §3.2, Review).
 */

// Words, and numbers written with , or . ("1,200", "2.1M").
const WORD_TOKEN_RE = /\p{N}+(?:[.,]\p{N}+)*\p{L}*|\p{L}+(?:['’]\p{L}+)*/gu;

/**
 * @param {string} source  the original bullet (or, for an Add, the note plus the job's bullets)
 * @param {string} text    the AI's new text
 * @return {Array<{text: string, added: boolean}>} segments that together are `text`;
 *   neighbouring added words are joined into one segment ("and pricing decisions").
 */
function markAddedWords(source, text) {
  text = String(text || '');
  const known = new Set((String(source || '').match(WORD_TOKEN_RE) || []).map(wordKey_));
  const segments = [];
  const push = (part, added) => {
    if (!part) return;
    const last = segments[segments.length - 1];
    if (last && last.added === added) last.text += part;
    else segments.push({ text: part, added });
  };
  let pos = 0;
  for (const m of text.matchAll(WORD_TOKEN_RE)) {
    const gap = text.slice(pos, m.index);
    const added = !known.has(wordKey_(m[0]));
    const last = segments[segments.length - 1];
    push(gap, added && !!last && last.added && /^\s*$/.test(gap));
    push(m[0], added);
    pos = m.index + m[0].length;
  }
  push(text.slice(pos), false);
  return segments;
}

// Same word regardless of case and of , . ' inside it ("1,200" = "1200").
function wordKey_(word) {
  return word.toLowerCase().replace(/[.,'’]/g, '');
}
