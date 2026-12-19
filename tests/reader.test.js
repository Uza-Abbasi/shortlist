// T3.2 Reader: walks the body and table cells of a Google Doc into the parser's
// lines, keeping each paragraph so the writer can change it later. Runs on a
// small fake of DocumentApp's elements.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSrc } = require('./helpers/loadSrc');

global.DocumentApp = { ElementType: { PARAGRAPH: 'PARAGRAPH', LIST_ITEM: 'LIST_ITEM', TABLE: 'TABLE', HORIZONTAL_RULE: 'HORIZONTAL_RULE' } };
const { readResume } = loadSrc('ResumeReader.js');

// runs: [[text, {bold, italic, underline, link}], ...]
function textOf(runs) {
  const text = runs.map((r) => r[0]).join('');
  const starts = [];
  const attrs = [];
  let pos = 0;
  runs.forEach(([t, a]) => { starts.push(pos); attrs.push(a || {}); pos += t.length; });
  const at = (i) => attrs[starts.filter((s) => s <= i).length - 1] || {};
  return {
    getText: () => text,
    getTextAttributeIndices: () => (text.length ? starts : []),
    isBold: (i) => !!at(i).bold, isItalic: (i) => !!at(i).italic, isUnderline: (i) => !!at(i).underline,
    getLinkUrl: (i) => at(i).link || null,
  };
}
function para(type, runs, heading) {
  const t = textOf(typeof runs === 'string' ? [[runs]] : runs);
  const el = { getType: () => type, getText: t.getText, getHeading: () => heading || 'NORMAL', editAsText: () => t };
  el.asParagraph = () => el; el.asListItem = () => el;
  return el;
}
const P = (runs, heading) => para('PARAGRAPH', runs, heading);
const LI = (runs) => para('LIST_ITEM', runs);
function container(children) {
  return { getNumChildren: () => children.length, getChild: (i) => children[i] };
}
function table(rows) {
  const t = {
    getType: () => 'TABLE',
    getNumRows: () => rows.length,
    getRow: (r) => ({ getNumCells: () => rows[r].length, getCell: (c) => container(rows[r][c]) }),
  };
  t.asTable = () => t;
  return t;
}
const doc = (children) => ({ getBody: () => container(children) });

test('paragraphs and list items in order, with heading style and container', () => {
  const { lines, elements } = readResume(doc([P('Jordan Lee', 'TITLE'), P('Acme — Analyst', 'HEADING2'), LI('Built models')]));
  assert.deepEqual(lines, [
    { i: 0, type: 'paragraph', text: 'Jordan Lee', heading: 'TITLE', container: 'body', inlineFormatting: false, bold: 'none' },
    { i: 1, type: 'paragraph', text: 'Acme — Analyst', heading: 'HEADING2', container: 'body', inlineFormatting: false, bold: 'none' },
    { i: 2, type: 'listItem', text: 'Built models', heading: 'NORMAL', container: 'body', inlineFormatting: false, bold: 'none' },
  ]);
  assert.equal(elements.length, 3);
  assert.equal(elements[2].getText(), 'Built models');
});

test('table cells are read row by row, left to right, each its own container; other elements are skipped', () => {
  const { lines, elements } = readResume(doc([
    P('Top'),
    { getType: () => 'HORIZONTAL_RULE' },
    table([[[P('Name')], [P('Acme'), LI('Built models')]], [[P('Skills')], [P('Excel')]]]),
    P('After'),
  ]));
  assert.deepEqual(lines.map((l) => [l.i, l.text, l.container]), [
    [0, 'Top', 'body'], [1, 'Name', 'body>t2.r0.c0'], [2, 'Acme', 'body>t2.r0.c1'], [3, 'Built models', 'body>t2.r0.c1'],
    [4, 'Skills', 'body>t2.r1.c0'], [5, 'Excel', 'body>t2.r1.c1'], [6, 'After', 'body'],
  ]);
  assert.equal(elements[3].getText(), 'Built models');
});

test('inline formatting: bold, italic, underline or a link on part of the text, not the whole of it', () => {
  const { lines } = readResume(doc([
    LI([['Cut costs '], ['20%', { bold: true }]]),
    LI([['All bold', { bold: true }]]),
    LI([['See '], ['portfolio', { link: 'https://example.com' }]]),
    LI([['Plain '], ['also plain']]),
    P(''),
  ]));
  assert.deepEqual(lines.map((l) => l.inlineFormatting), [true, false, true, false, false]);
});

test('bold: all, none or some of the letters and digits (spaces and punctuation do not count)', () => {
  const { lines } = readResume(doc([
    P([['Acme Corp', { bold: true }], ['  ']]),
    P('Tools: Excel, SQL'),
    P([['Acme', { bold: true }], [' Corp']]),
    P(''),
  ]));
  assert.deepEqual(lines.map((l) => l.bold), ['all', 'none', 'some', 'none']);
});
