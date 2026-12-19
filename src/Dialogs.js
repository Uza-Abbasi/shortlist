/**
 * Shortlist — what the Settings and Tailor dialogs call through
 * google.script.run. Errors are thrown with a message the dialog shows as is.
 */

const MESSAGES = {
  resume: "Can't open that resume. Check the link, and make sure you can open it with this Google account.",
  folder: "Can't open that folder. Check the link, or switch back to Tailored resumes.",
  noResume: 'Add the link to your resume in Shortlist → Settings first.',
  noJobs: 'Shortlist couldn\'t find any jobs in this resume. It looks for lines with dates, like "2021 – Present", ' +
    'with bullets or short paragraphs under them. See "If the scan finds nothing" in the README.',
  noBullets: 'Shortlist found jobs but no bullets under them. It looks for bulleted lists, or short paragraphs, under each job.',
};

// ---- Settings dialog ------------------------------------------------------

function settingsDialogData() {
  const settings = loadSettings_();
  const data = { settings, resumeLink: '', folderLink: '', scan: null, scanError: '' };
  if (settings.resumeId) {
    data.resumeLink = 'https://docs.google.com/document/d/' + settings.resumeId + '/edit';
    try {
      data.scan = scanSummary_(settings.resumeId, settings.prefs);
    } catch (e) {
      data.scanError = e.message;
    }
  }
  if (settings.folderId) data.folderLink = 'https://drive.google.com/drive/folders/' + settings.folderId;
  return data;
}

/** rows: the scan screen's current checkboxes, or null to use the saved choices. */
function scanForSettings(resumeLink, rows) {
  const id = idFromLink(resumeLink);
  if (!id) throw new Error(MESSAGES.resume);
  const prefs = rows ? prefsFromChoices(rows) : loadSettings_().prefs;
  return scanSummary_(id, prefs);
}

/** today: { year, month, day } from the dialog, so the date is the user's own. */
function fileNamePreview(fileName, today) {
  const f = normalizeSettings({ fileName }).fileName;
  return buildFileName({
    base: f.base || 'Your Name Resume',
    company: 'Acme Corp',
    role: 'Product Analyst',
    includeCompany: f.includeCompany,
    includeRole: f.includeRole,
    dateFormat: f.includeDate ? f.dateFormat : null,
    date: dateFromParts_(today),
  });
}

/** form: { resumeLink, level, fileName, useDefaultFolder, folderLink, rows } */
function saveSettingsFromDialog(form) {
  const resumeId = idFromLink(form.resumeLink);
  if (!resumeId) throw new Error(MESSAGES.resume);
  openResume_(resumeId);
  let folderId = '';
  if (!form.useDefaultFolder) {
    folderId = idFromLink(form.folderLink);
    if (!folderId) throw new Error(MESSAGES.folder);
    try {
      DriveApp.getFolderById(folderId).getName();
    } catch (e) {
      throw new Error(MESSAGES.folder);
    }
  }
  const old = loadSettings_();
  const sameResume = old.resumeId === resumeId;
  return storeSettings_({
    resumeId,
    level: form.level,
    fileName: form.fileName,
    folderId,
    prefs: form.rows ? prefsFromChoices(form.rows) : sameResume ? old.prefs : {},
  });
}

function scanSummary_(resumeId, prefs) {
  const doc = openResume_(resumeId);
  const read = readResume(doc);
  const model = parseResume(read.lines, prefs);
  const firstLine = read.lines.map((l) => l.text.trim()).filter(Boolean)[0] || '';
  return {
    resumeName: doc.getName(),
    suggestedBase: suggestBaseName(firstLine),
    jobCount: model.jobs.length,
    bulletCount: model.jobs.reduce((n, j) => n + j.bullets.length, 0),
    rows: model.jobs.map((j) => ({
      key: j.key, header: j.header, bullets: j.bullets.length, labels: j.labels.map((l) => l.text),
      keep: j.locked, notJob: false, auto: j.included,
    })).concat(model.ignored.map((x) => ({
      key: x.key, header: x.header, bullets: null, labels: [], keep: false, notJob: true, auto: x.auto,
    }))),
  };
}

// ---- Tailor dialog --------------------------------------------------------

function tailorDialogData() {
  const settings = loadSettings_();
  if (!settings.resumeId) return { needsSetup: true, message: MESSAGES.noResume };
  const doc = openResume_(settings.resumeId);
  const model = parseResume(readResume(doc).lines, settings.prefs);
  if (!model.jobs.length) throw new Error(MESSAGES.noJobs);
  if (!model.jobs.some((j) => j.bullets.length)) throw new Error(MESSAGES.noBullets);
  return { needsSetup: false, resumeName: doc.getName(), level: settings.level, fileName: settings.fileName, model };
}

function promptFor(input) {
  return buildPrompt({
    model: input.model, jobDescription: input.jobDescription, company: input.company, role: input.role,
    level: input.level, notes: [],
  });
}

function fixupMessage() {
  return buildFixupMessage();
}

/** Checks the pasted reply, and marks the words each rewrite adds. */
function checkReplyFor(input) {
  const result = checkAnswer(input.reply, input.model, { level: input.level, notes: [] });
  if (!result.ok) return { result, marks: {} };
  const marks = {};
  input.model.jobs.forEach((job) => job.bullets.forEach((b) => {
    const s = result.bullets[b.id];
    if (s && s.action === 'rewrite') marks[b.id] = markAddedWords(b.text, s.text);
  }));
  return { result, marks };
}

/** input: { model, decisions, company, role, today: { year, month, day } } */
function generateTailored(input) {
  return writeTailored_(loadSettings_(), input);
}

// ---- Shared ---------------------------------------------------------------

function openResume_(id) {
  try {
    return DocumentApp.openById(id);
  } catch (e) {
    throw new Error(MESSAGES.resume);
  }
}

// google.script.run can't pass a Date, so the dialog sends its own local date.
function dateFromParts_(today) {
  if (!today || !today.year) return new Date();
  return new Date(Number(today.year), Number(today.month) - 1, Number(today.day));
}
