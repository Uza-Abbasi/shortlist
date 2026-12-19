// Writer helpers on a small fake of DocumentApp: where a rewrite's formatting
// comes from, and removing the last line of a table cell.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSrc } = require('./helpers/loadSrc');

global.DocumentApp = { ElementType: { TABLE_CELL: 'TABLE_CELL', BODY_SECTION: 'BODY_SECTION' } };
const { replaceText_, removeParagraph_, outputFolder_, existingNames_, writeTailored_, addBulletAfter_, applyPlan_, planEdits, parseResume } =
  loadSrc('FileNamer.js', 'ResumeParser.js', 'EditPlan.js', 'Dialogs.js', 'ResumeWriter.js');
const { P, LI, number } = require('./helpers/lines');

// A paragraph whose characters each carry a font size and a link. Inserted
// text takes both from the character before it, as Google Docs does.
function sizedParagraph(runs) {
  let chars = [];
  runs.forEach(([t, size, link]) => { for (const ch of t) chars.push({ ch, size, link: link || null }); });
  const text = {
    getText: () => chars.map((c) => c.ch).join(''),
    getTextAttributeIndices: () => {
      const out = [];
      chars.forEach((c, i) => {
        if (i === 0 || c.size !== chars[i - 1].size || c.link !== chars[i - 1].link) out.push(i);
      });
      return out;
    },
    getLinkUrl: (i) => chars[i].link,
    setLinkUrl: (from, to, url) => { for (let i = from; i <= to; i++) chars[i].link = url; },
    insertText: (at, s) => {
      const from = chars[at > 0 ? at - 1 : 0];
      chars = chars.slice(0, at).concat([...s].map((ch) => ({ ch, size: from.size, link: from.link })), chars.slice(at));
    },
    deleteText: (from, to) => { chars = chars.slice(0, from).concat(chars.slice(to + 1)); },
  };
  return {
    editAsText: () => text, text,
    sizes: () => [...new Set(chars.map((c) => c.size))],
    links: () => [...new Set(chars.map((c) => c.link))],
  };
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

// A body or cell whose children are kept in a list, for removeParagraph_.
function container(type, kinds) {
  const children = kinds.map((kind) => ({ kind }));
  const c = {
    children,
    getType: () => type,
    getChildIndex: (x) => children.indexOf(x),
    getNumChildren: () => children.length,
    asBody: () => c,
    asTableCell: () => c,
    appendParagraph: () => { const e = { kind: 'empty' }; children.push(e); return e; },
  };
  children.forEach((x) => {
    x.getParent = () => c;
    x.removeFromParent = () => children.splice(children.indexOf(x), 1);
  });
  return c;
}

test('removing a line in the middle of the body removes just that line', () => {
  const body = container('BODY_SECTION', ['job', 'bullet', 'next']);
  removeParagraph_(body.children[1]);
  assert.deepEqual(body.children.map((c) => c.kind), ['job', 'next']);
});

test('removing the last line of the body leaves an empty line in its place', () => {
  const body = container('BODY_SECTION', ['job', 'bullet']);
  removeParagraph_(body.children[1]);
  assert.deepEqual(body.children.map((c) => c.kind), ['job', 'empty']);
});

test('removing a line in the middle of a table cell adds no empty line', () => {
  let minHeight = 0;
  const cell = container('TABLE_CELL', ['job', 'bullet', 'next']);
  cell.getParentRow = () => ({ getMinimumHeight: () => minHeight, setMinimumHeight: (h) => { minHeight = h; } });
  removeParagraph_(cell.children[1]);
  assert.deepEqual(cell.children.map((c) => c.kind), ['job', 'next']);
});

test('a rewrite of a bullet with a long link in it is not a link', () => {
  const p = sizedParagraph([['Wrote ', 10], ['a long linked article title about pricing', 10, 'https://example.com/a'], [' for the blog', 10]]);
  replaceText_(p, 'Wrote about pricing for the company blog', '');
  assert.equal(p.text.getText(), 'Wrote about pricing for the company blog');
  assert.deepEqual(p.links(), [null]);
});

test('a rewrite of a bullet that is one whole link is not a link', () => {
  const p = sizedParagraph([['Read my pricing article', 10, 'https://example.com/a']]);
  replaceText_(p, 'Wrote a pricing article', '');
  assert.deepEqual(p.links(), [null]);
});

// Drive fakes: iterators, folders and files.
const iter = (list) => { let k = 0; return { hasNext: () => k < list.length, next: () => list[k++] }; };
const folder = (name, trashed, files) => ({
  name, getName: () => name, isTrashed: () => !!trashed,
  getFiles: () => iter(files || []),
});
const file = (name, trashed) => ({ getName: () => name, isTrashed: () => !!trashed });

test('the default folder skips a "Tailored resumes" folder that is in the trash', () => {
  const trashed = folder('Tailored resumes', true);
  const created = [];
  const parent = {
    getFoldersByName: () => iter([trashed]),
    createFolder: (name) => { const f = folder(name, false); created.push(f); return f; },
  };
  const original = { getParents: () => iter([parent]) };
  const out = outputFolder_({ folderId: '' }, original);
  assert.equal(created.length, 1);
  assert.equal(out, created[0]);
});

test('a chosen output folder that is in the trash is refused', () => {
  global.DriveApp = { getFolderById: () => folder('Applications', true) };
  assert.throws(() => outputFolder_({ folderId: 'x'.repeat(30) }, {}), /trash/);
});

test('names of files in the trash do not count as taken', () => {
  const f = folder('Tailored resumes', false, [file('Jordan Lee Resume – Acme', true), file('Jordan Lee Resume – Globex.pdf', false)]);
  assert.deepEqual(existingNames_(f), ['Jordan Lee Resume – Globex']);
});

// ---------- Carried-over fixes (post-beta): Google errors ----------

const SETTINGS = { resumeId: 'r', folderId: '', fileName: { base: 'Jordan Lee Resume', includeCompany: false } };
const INPUT = { company: '', role: '', today: { year: 2026, month: 12, day: 18 }, model: { jobs: [] }, decisions: {}, level: 2 };

test('a resume that was deleted or unshared gives Shortlist\'s message, not Google\'s', () => {
  global.DriveApp = { getFileById: () => { throw new Error('No item with the given ID could be found.'); } };
  assert.throws(() => writeTailored_(SETTINGS, INPUT), /Can't open that resume\./);
});

test('when generating fails, the first error is shown even if trashing the partial copy fails too', () => {
  const out = folder('Tailored resumes', false, []);
  const parent = { getFoldersByName: () => iter([out]) };
  const copy = { getId: () => 'copy', setTrashed: () => { throw new Error('Drive said no'); } };
  const original = { getParents: () => iter([parent]), makeCopy: () => copy };
  global.DriveApp = { getFileById: () => original };
  global.DocumentApp.openById = () => { throw new Error('Docs is busy'); };
  try {
    assert.throws(() => writeTailored_(SETTINGS, INPUT), /Docs is busy/);
  } finally {
    delete global.DocumentApp.openById;
  }
});

test('when "Tailored resumes" can\'t be created next to the resume, it goes in My Drive', () => {
  const created = [];
  const root = {
    getFoldersByName: () => iter([]),
    createFolder: (name) => { const f = folder(name, false); created.push(f); return f; },
  };
  const shared = { getFoldersByName: () => iter([]), createFolder: () => { throw new Error('Access denied: DriveApp.'); } };
  global.DriveApp = { getRootFolder: () => root };
  const out = outputFolder_({ folderId: '' }, { getParents: () => iter([shared]) });
  assert.equal(created.length, 1);
  assert.equal(out, created[0]);
});

// ---------- Carried-over fixes (post-beta): custom output folder ----------

test('when the copy can\'t be saved in the chosen folder, Shortlist says so instead of Google\'s error', () => {
  const chosen = folder('Team folder', false, []);
  const original = { makeCopy: () => { throw new Error('Access denied: DriveApp.'); } };
  global.DriveApp = { getFileById: () => original, getFolderById: () => chosen };
  assert.throws(() => writeTailored_(Object.assign({}, SETTINGS, { folderId: 'f'.repeat(30) }), INPUT),
    /Can't save into that folder/);
});

// ---------- Gap notes: Adds ----------

// A list item or paragraph in a container, with a sized text model, that can
// be copied and inserted the way Google Docs does.
function bulletIn(container, type, runs) {
  const p = sizedParagraph(runs);
  p.getType = () => type;
  p.getParent = () => container;
  p.copy = () => { const c = sizedParagraph(runs); c.getType = () => type; c.copy = p.copy; c.copiedFrom = p; return c; };
  return p;
}
function docContainer() {
  const children = [];
  const c = {
    children,
    getChildIndex: (x) => children.indexOf(x),
    insertListItem: (k, item) => { item.getParent = () => c; children.splice(k, 0, item); item.kind = 'LIST_ITEM'; return item; },
    insertParagraph: (k, para) => { para.getParent = () => c; children.splice(k, 0, para); para.kind = 'PARAGRAPH'; return para; },
  };
  return c;
}

test('an added bullet is a copy of the job\'s last bullet, inserted right after it, with the new text', () => {
  global.DocumentApp.ElementType.LIST_ITEM = 'LIST_ITEM';
  const body = docContainer();
  const last = bulletIn(body, 'LIST_ITEM', [['Ran weekly reviews', 11]]);
  body.children.push({ kind: 'header' }, last, { kind: 'next job' });
  const added = addBulletAfter_(last, 'Wrote dbt models for reporting', '');
  assert.deepEqual(body.children.map((x) => x.kind || (x === last ? 'last' : '?')), ['header', 'last', 'LIST_ITEM', 'next job']);
  assert.equal(added.copiedFrom, last);
  assert.equal(added.text.getText(), 'Wrote dbt models for reporting');
  assert.deepEqual(added.sizes(), [11]);
});

test('a paragraph bullet keeps its typed marker, and a second add goes after the first', () => {
  const body = docContainer();
  const last = bulletIn(body, 'PARAGRAPH', [['• Ran weekly reviews', 11]]);
  body.children.push(last);
  const first = addBulletAfter_(last, 'Wrote dbt models', '• ');
  const second = addBulletAfter_(first, 'Mentored 2 analysts', '• ');
  assert.deepEqual(body.children.map((x) => x.text.getText()), ['• Ran weekly reviews', '• Wrote dbt models', '• Mentored 2 analysts']);
  assert.equal(second.kind, 'PARAGRAPH');
});

test('when the copy fails in the chosen folder for another reason, Google\'s error is kept, not blamed on the folder', () => {
  const chosen = folder('Team folder', false, []);
  const original = { makeCopy: () => { throw new Error('Service error: Drive'); } };
  global.DriveApp = { getFileById: () => original, getFolderById: () => chosen };
  assert.throws(() => writeTailored_(Object.assign({}, SETTINGS, { folderId: 'f'.repeat(30) }), INPUT),
    (e) => /Service error: Drive/.test(e.message) && !/Can't save into that folder/.test(e.message));
});

test('one job with a rewrite, an added bullet and its last bullet removed: the add takes the last bullet\'s place, with no empty line', () => {
  global.DocumentApp.ElementType.LIST_ITEM = 'LIST_ITEM';
  // The job's last bullet is the last line of its table cell, as in Google's templates.
  const lines = number([P('Litware — Data Analyst'), P('Seattle, WA · Jun 2018 – Mar 2021'),
    LI('Built monthly revenue forecasts'), LI('Created dashboards for 5 teams'), LI('Organized team files')]);
  const model = parseResume(lines, {});
  const cell = docContainer();
  cell.getType = () => 'TABLE_CELL';
  cell.getNumChildren = () => cell.children.length;
  cell.asTableCell = () => ({ appendParagraph: (t) => { const e = bulletIn(cell, 'PARAGRAPH', [[t || ' ', 11]]); e.blank = true; cell.children.push(e); return e; },
    getParentRow: () => ({ getMinimumHeight: () => 0, setMinimumHeight: () => {} }) });
  const elements = lines.map((l) => bulletIn(cell, l.type === 'listItem' ? 'LIST_ITEM' : 'PARAGRAPH', [[l.text, 11]]));
  elements.forEach((e) => { cell.children.push(e); });
  cell.children.forEach((e) => { e.removeFromParent = () => cell.children.splice(cell.children.indexOf(e), 1); });
  const insert = (k, item) => { item.getParent = () => cell; item.removeFromParent = () => cell.children.splice(cell.children.indexOf(item), 1); cell.children.splice(k, 0, item); return item; };
  cell.insertListItem = insert;
  cell.insertParagraph = insert;

  const plan = planEdits(model, { bullets: { 'J1.B1': { action: 'rewrite', text: 'Built monthly revenue forecasts in SQL' }, 'J1.B3': { action: 'remove' } },
    adds: [{ job: 'J1', text: 'Wrote dbt models for reporting' }] }, 2);
  applyPlan_(plan, elements);
  assert.deepEqual(cell.children.map((e) => e.text.getText()), ['Litware — Data Analyst', 'Seattle, WA · Jun 2018 – Mar 2021',
    'Built monthly revenue forecasts in SQL', 'Created dashboards for 5 teams', 'Wrote dbt models for reporting']);
  assert.equal(cell.children.some((e) => e.blank), false);
});

test('a passing Google error that mentions "accessing" isn\'t blamed on the chosen folder', () => {
  const chosen = folder('Team folder', false, []);
  const original = { makeCopy: () => { throw new Error('Service error: Drive failed while accessing document'); } };
  global.DriveApp = { getFileById: () => original, getFolderById: () => chosen };
  assert.throws(() => writeTailored_(Object.assign({}, SETTINGS, { folderId: 'f'.repeat(30) }), INPUT), /failed while accessing/);
});
