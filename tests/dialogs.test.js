// Dialog endpoints, with Google's services replaced by small fakes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSrc } = require('./helpers/loadSrc');
const { P, number, fictional } = require('./helpers/lines');

const g = loadSrc('SettingsModel.js', 'Links.js', 'FileNamer.js', 'ResumeParser.js', 'PromptBuilder.js', 'AnswerChecker.js', 'WordMarks.js', 'Dialogs.js');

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
  const prefs = { locked: ['proseware senior product analyst austin tx'], ignored: ['state university b s information systems'], included: [] };
  const saved = g.loadSettings_;
  g.loadSettings_ = () => g.normalizeSettings({ resumeId: 'c'.repeat(30), prefs });
  try {
    assert.deepEqual(g.saveSettingsFromDialog(form('JL Resume')).prefs, prefs);
  } finally {
    g.loadSettings_ = saved;
  }
});

// ---------- Carried-over fixes (post-beta): custom output folder ----------

const FOLDER_LINK = 'https://drive.google.com/drive/folders/' + 'b'.repeat(30);
const DOC_LINK_AS_FOLDER = 'https://docs.google.com/document/d/' + 'd'.repeat(30) + '/edit';

test('a Doc link pasted as the output folder is refused as a file, not a folder', () => {
  lines = number([P('JORDAN LEE')]);
  // DriveApp opens a file's ID as a folder without complaint.
  global.DriveApp = {
    getFolderById: () => ({ getName: () => 'Cover letter', isTrashed: () => false }),
    getFileById: () => ({ getMimeType: () => 'application/vnd.google-apps.document' }),
  };
  const custom = form('JL Resume', { useDefaultFolder: false, folderLink: DOC_LINK_AS_FOLDER });
  assert.throws(() => g.saveSettingsFromDialog(custom), /link is to a file, not a folder/);
});

test('a folder the user can only view is refused when saving', () => {
  lines = number([P('JORDAN LEE')]);
  global.Session = { getEffectiveUser: () => ({ getEmail: () => 'someone@example.com' }) };
  global.DriveApp = {
    Permission: { VIEW: 'VIEW', COMMENT: 'COMMENT', EDIT: 'EDIT', OWNER: 'OWNER' },
    getFolderById: () => ({ getName: () => 'Team folder', isTrashed: () => false, getAccess: () => 'VIEW' }),
    getFileById: () => ({ getMimeType: () => 'application/vnd.google-apps.folder' }),
  };
  try {
    const custom = form('JL Resume', { useDefaultFolder: false, folderLink: FOLDER_LINK });
    assert.throws(() => g.saveSettingsFromDialog(custom), /can only view that folder/);
  } finally {
    delete global.Session;
  }
});

test('a folder the user can edit is saved', () => {
  lines = number([P('JORDAN LEE')]);
  global.Session = { getEffectiveUser: () => ({ getEmail: () => 'someone@example.com' }) };
  global.DriveApp = {
    Permission: { VIEW: 'VIEW', COMMENT: 'COMMENT', EDIT: 'EDIT', OWNER: 'OWNER' },
    getFolderById: () => ({ getName: () => 'Applications', isTrashed: () => false, getAccess: () => 'EDIT' }),
    getFileById: () => ({ getMimeType: () => 'application/vnd.google-apps.folder' }),
  };
  try {
    const custom = form('JL Resume', { useDefaultFolder: false, folderLink: FOLDER_LINK });
    assert.equal(g.saveSettingsFromDialog(custom).folderId, 'b'.repeat(30));
  } finally {
    delete global.Session;
  }
});

// ---------- Gap notes: Update suggestions ----------

const NOTE = { requirement: 'dbt experience', note: 'Wrote dbt models for the monthly usage report' };

test('the prompt carries the gap notes', () => {
  const model = g.parseResume(number(fictional()), {});
  const text = g.promptFor({ model, jobDescription: 'Senior Product Analyst', level: 2, notes: [NOTE] });
  assert.ok(text.includes('ADDITIONAL EXPERIENCE\n- For gap "dbt experience": Wrote dbt models for the monthly usage report'));
});

test('checking a reply with notes keeps its adds and marks the words they add', () => {
  const model = g.parseResume(number(fictional()), {});
  const reply = JSON.stringify({ jobs: [], bullets: [{ id: 'J1.B1', action: 'keep' }], gaps: [], cut_first: [],
    add: [{ job: 'J1', text: 'Wrote dbt models for the monthly usage report used by 12 teams', reason: 'From your note' }] });
  const r = g.checkReplyFor({ reply, model, level: 2, notes: [NOTE] });
  assert.equal(r.result.adds.length, 1);
  // "used by" and "12" are in J1's own bullets ("used by executives", "12 markets"); J1 says "team", not "teams".
  assert.deepEqual(r.marks['add:0'].filter((m) => m.added).map((m) => m.text), ['teams']);
  assert.deepEqual(r.result.adds[0].flags, []);
});
