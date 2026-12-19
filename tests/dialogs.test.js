// Dialog endpoints, with Google's services replaced by small fakes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSrc } = require('./helpers/loadSrc');
const { P, number, fictional } = require('./helpers/lines');

const g = loadSrc('SettingsModel.js', 'Links.js', 'FileNamer.js', 'ResumeParser.js', 'Dialogs.js');

const LINK = 'https://docs.google.com/document/d/' + 'a'.repeat(30) + '/edit';
let lines = [];
g.openResume_ = () => ({ getName: () => 'Resume - Jordan Lee (2025)' });
g.readResume = () => ({ lines, elements: [] });
g.loadSettings_ = () => g.normalizeSettings({});
g.storeSettings_ = (s) => g.normalizeSettings(s);

const form = (base, extra) => Object.assign({
  resumeLink: LINK, level: 2, fileName: { base, includeCompany: true }, useDefaultFolder: true, folderLink: '', rows: null,
}, extra);

test('saving with no base name fills it from the resume\'s first line, not the file name', () => {
  lines = number([P('\u200B'), P('JORDAN LEE'), P('Product Analyst')]);
  assert.equal(g.saveSettingsFromDialog(form('  ')).fileName.base, 'Jordan Lee Resume');
});

test('a base name the user typed is kept', () => {
  lines = number([P('JORDAN LEE')]);
  assert.equal(g.saveSettingsFromDialog(form('JL Resume')).fileName.base, 'JL Resume');
});

test('the scan suggests the same base name, skipping a zero-width first line', () => {
  lines = number([P('\u200B')].concat(fictional()));
  const first = fictional()[0].text;
  assert.equal(g.scanSummary_('id', {}).suggestedBase, g.suggestBaseName(first));
  assert.notEqual(g.scanSummary_('id', {}).suggestedBase, 'Resume');
});

test('saving a custom output folder that is in the trash is refused', () => {
  lines = number([P('JORDAN LEE')]);
  global.DriveApp = { getFolderById: () => ({ getName: () => 'Applications', isTrashed: () => true }) };
  const custom = form('JL Resume', { useDefaultFolder: false, folderLink: 'https://drive.google.com/drive/folders/' + 'b'.repeat(30) });
  assert.throws(() => g.saveSettingsFromDialog(custom), /trash/);
});

test('changing the resume and saving without a scan keeps the per-job choices, as a scan does', () => {
  lines = number([P('JORDAN LEE')]);
  const prefs = { locked: ['northwind homes strategy operations analyst denver co'], ignored: ['state university b s finance'], included: [] };
  const saved = g.loadSettings_;
  g.loadSettings_ = () => g.normalizeSettings({ resumeId: 'c'.repeat(30), prefs });
  try {
    assert.deepEqual(g.saveSettingsFromDialog(form('JL Resume')).prefs, prefs);
  } finally {
    g.loadSettings_ = saved;
  }
});
