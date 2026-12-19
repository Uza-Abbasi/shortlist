// T3.1 Settings: defaults for anything missing or invalid, and the scan
// screen's checkboxes turned into the saved per-job choices.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSrc } = require('./helpers/loadSrc');

const { normalizeSettings, prefsFromChoices } = loadSrc('SettingsModel.js');

test('nothing saved yet gives the design defaults', () => {
  assert.deepEqual(normalizeSettings(null), {
    resumeId: '',
    level: 2,
    fileName: { base: '', includeCompany: true, includeRole: false, includeDate: false, dateFormat: 'full' },
    folderId: '',
    aiMode: 'paste',
    geminiModel: 'fast',
    prefs: { locked: [], ignored: [], included: [] },
  });
});

test('saved values are kept; invalid ones fall back to the defaults', () => {
  const s = normalizeSettings({
    resumeId: 'abc', level: '1', folderId: 'f1',
    fileName: { base: ' Jordan Lee Resume ', includeCompany: false, includeRole: 'yes', includeDate: true, dateFormat: 'weekly' },
    prefs: { locked: ['proseware'], ignored: 'oops', included: [3, 'state college'] },
  });
  assert.equal(s.level, 1);
  assert.deepEqual(s.fileName, { base: 'Jordan Lee Resume', includeCompany: false, includeRole: false, includeDate: true, dateFormat: 'full' });
  assert.deepEqual(s.prefs, { locked: ['proseware'], ignored: [], included: ['state college'] });
  assert.equal(normalizeSettings({ level: 7 }).level, 2);
});

test('scan checkboxes become locked, ignored and included keys', () => {
  const prefs = prefsFromChoices([
    { key: 'proseware', auto: false, keep: true, notJob: false },
    { key: 'litware', auto: false, keep: false, notJob: true },   // marked Not a job
    { key: 'state college', auto: true, keep: false, notJob: true }, // left as set aside by its section
    { key: 'bootcamp', auto: true, keep: true, notJob: false },     // under Education but marked a job, and kept
    { key: '', auto: false, keep: true, notJob: false },             // no key: skipped
  ]);
  assert.deepEqual(prefs, { locked: ['proseware', 'bootcamp'], ignored: ['litware'], included: ['bootcamp'] });
});
