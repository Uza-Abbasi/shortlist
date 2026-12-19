// Writer helpers on a small fake of DocumentApp: where a rewrite's formatting
// comes from, and removing the last line of a table cell.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSrc } = require('./helpers/loadSrc');

global.DocumentApp = { ElementType: { TABLE_CELL: 'TABLE_CELL', BODY_SECTION: 'BODY_SECTION' } };
const { replaceText_, removeParagraph_ } = loadSrc('EditPlan.js', 'ResumeWriter.js');

// A paragraph whose characters each carry a font size. Inserted text takes the
// size of the character before it, as Google Docs does.
function sizedParagraph(runs) {
  let chars = [];
  runs.forEach(([t, size]) => { for (const ch of t) chars.push({ ch, size }); });
  const text = {
    getText: () => chars.map((c) => c.ch).join(''),
    getTextAttributeIndices: () => {
      const out = [];
      chars.forEach((c, i) => { if (i === 0 || c.size !== chars[i - 1].size) out.push(i); });
      return out;
    },
    insertText: (at, s) => {
      const size = chars[at > 0 ? at - 1 : 0].size;
      chars = chars.slice(0, at).concat([...s].map((ch) => ({ ch, size })), chars.slice(at));
    },
    deleteText: (from, to) => { chars = chars.slice(0, from).concat(chars.slice(to + 1)); },
  };
  return { editAsText: () => text, sizes: () => [...new Set(chars.map((c) => c.size))], text };
}

test('a rewrite takes the size of most of the old text, not an odd first word', () => {
  // Google's Swiss template: "Lorem" at 9 pt, the rest at 10 pt.
  const p = sizedParagraph([['Lorem', 9], [' ipsum dolor sit amet, consectetur.', 10]]);
  replaceText_(p, 'Led pricing analysis for a product line.', '');
  assert.equal(p.text.getText(), 'Led pricing analysis for a product line.');
  assert.deepEqual(p.sizes(), [10]);
});

test('a rewrite keeps a typed marker in front', () => {
  const p = sizedParagraph([['• ', 10], ['Old bullet text', 10]]);
  replaceText_(p, 'New text', '•');
  assert.equal(p.text.getText(), '• New text');
});

test('removing the last line of a table cell clears the row minimum height', () => {
  let minHeight = 265; // Swiss: 3.68 in, sized for the template's three jobs
  const row = { getMinimumHeight: () => minHeight, setMinimumHeight: (h) => { minHeight = h; } };
  const children = [];
  const cell = {
    getType: () => 'TABLE_CELL',
    getChildIndex: (c) => children.indexOf(c),
    getNumChildren: () => children.length,
    asTableCell: () => cell,
    getParentRow: () => row,
    appendParagraph: () => { const e = { kind: 'empty' }; children.push(e); return e; },
  };
  const para = { getParent: () => cell, removeFromParent: () => children.splice(children.indexOf(para), 1) };
  children.push({ kind: 'job' }, para);
  removeParagraph_(para);
  assert.equal(minHeight, 0);
  assert.equal(children.indexOf(para), -1);
  assert.deepEqual(children.map((c) => c.kind), ['job', 'empty']);
});
