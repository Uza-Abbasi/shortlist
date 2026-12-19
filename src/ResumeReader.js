/**
 * Shortlist — resume reader (Google Docs → the parser's lines, design §5.2).
 * Walks the body and table cells in reading order. Keeps each paragraph in
 * `elements`, indexed like `lines`, so the writer can change it later.
 */

/** @return {{lines: object[], elements: object[]}} */
function readResume(doc) {
  const out = { lines: [], elements: [] };
  readContainer_(doc.getBody(), 'body', out);
  return out;
}

function readContainer_(container, path, out) {
  const types = DocumentApp.ElementType;
  for (let c = 0; c < container.getNumChildren(); c++) {
    const el = container.getChild(c);
    const type = el.getType();
    if (type === types.PARAGRAPH || type === types.LIST_ITEM) {
      const isItem = type === types.LIST_ITEM;
      const p = isItem ? el.asListItem() : el.asParagraph();
      out.lines.push({
        i: out.lines.length,
        type: isItem ? 'listItem' : 'paragraph',
        text: p.getText(),
        heading: String(p.getHeading()),
        container: path,
        inlineFormatting: hasInlineFormatting_(p.editAsText()),
        bold: boldOf_(p.editAsText()),
      });
      out.elements.push(p);
    } else if (type === types.TABLE) {
      const table = el.asTable();
      for (let r = 0; r < table.getNumRows(); r++) {
        const row = table.getRow(r);
        for (let k = 0; k < row.getNumCells(); k++) {
          readContainer_(row.getCell(k), path + '>t' + c + '.r' + r + '.c' + k, out);
        }
      }
    }
  }
}

// True when bold, italic, underline or a link covers part of the text but not
// all of it. A rewrite comes out plain, so the review screen notes it.
function hasInlineFormatting_(text) {
  const starts = text.getTextAttributeIndices();
  if (starts.length < 2) return false;
  const look = (i) => [!!text.isBold(i), !!text.isItalic(i), !!text.isUnderline(i), !!text.getLinkUrl(i)].join();
  const first = look(starts[0]);
  return starts.some((i) => look(i) !== first);
}

// Whether 'all', 'none' or 'some' of the letters and digits are bold, so the
// parser can tell a bold company line from a plain line above it.
function boldOf_(text) {
  const raw = text.getText();
  const starts = text.getTextAttributeIndices();
  let any = false;
  let all = true;
  starts.forEach((s, k) => {
    const end = k + 1 < starts.length ? starts[k + 1] : raw.length;
    if (!/[\p{L}\p{N}]/u.test(raw.slice(s, end))) return;
    if (text.isBold(s)) any = true;
    else all = false;
  });
  if (!any) return 'none';
  return all ? 'all' : 'some';
}
