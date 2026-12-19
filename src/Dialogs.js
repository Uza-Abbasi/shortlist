/**
 * Shortlist — what the Settings and Tailor dialogs call through
 * google.script.run. Errors are thrown with a message the dialog shows as is.
 */

const MESSAGES = {
  resume: "Can't open that resume. Check the link, and make sure you can open it with this Google account.",
  folder: "Can't open that folder. Check the link, or switch back to Tailored resumes.",
  folderTrashed: 'That folder is in the trash. Choose another folder in Shortlist → Settings, or switch back to Tailored resumes.',
  notFolder: 'That link is to a file, not a folder. Paste the link to a Google Drive folder, or switch back to Tailored resumes.',
  folderViewOnly: 'You can only view that folder, so Shortlist can\'t save into it. Choose a folder you can edit, or switch back to Tailored resumes.',
  folderWrite: 'Can\'t save into that folder. Choose another folder in Shortlist → Settings, or switch back to Tailored resumes.',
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
  data.hasGeminiKey = hasGeminiKey_();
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
  const doc = openResume_(resumeId);
  let folderId = '';
  if (!form.useDefaultFolder) {
    folderId = idFromLink(form.folderLink);
    if (!folderId) throw new Error(MESSAGES.folder);
    openFolder_(folderId);
  }
  // An empty base name is filled now, so the saved name is the one the
  // preview shows and the one every file gets.
  const fileName = Object.assign({}, form.fileName);
  if (!String(fileName.base || '').trim()) fileName.base = baseNameFromLines_(readResume(doc).lines);
  // Per-job choices are keyed by job header, so they carry over to a new
  // resume (or a new version of it) wherever a job's header is the same, just
  // as they do when the new resume is scanned first.
  return storeSettings_({
    resumeId,
    level: form.level,
    fileName,
    folderId,
    aiMode: form.aiMode,
    geminiModel: form.geminiModel,
    prefs: form.rows ? prefsFromChoices(form.rows) : loadSettings_().prefs,
  });
}

function scanSummary_(resumeId, prefs) {
  const doc = openResume_(resumeId);
  const read = readResume(doc);
  const model = parseResume(read.lines, prefs);
  return {
    resumeName: doc.getName(),
    suggestedBase: baseNameFromLines_(read.lines),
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
  return { needsSetup: false, resumeName: doc.getName(), level: settings.level, fileName: settings.fileName, model,
    aiMode: settings.aiMode, geminiModel: settings.geminiModel, hasGeminiKey: hasGeminiKey_() };
}

/** input.notes: the gap notes, [{ requirement, note }], for Update suggestions. */
function promptFor(input) {
  return buildPrompt({
    model: input.model, jobDescription: input.jobDescription, company: input.company, role: input.role,
    level: input.level, notes: input.notes || [],
  });
}

function fixupMessage() {
  return buildFixupMessage();
}

/**
 * Checks the pasted reply, and marks the words each rewrite or add brings in.
 * An add's source is the person's notes plus that job's bullets (design §3.2).
 */
function checkReplyFor(input) {
  const notes = input.notes || [];
  const result = checkAnswer(input.reply, input.model, { level: input.level, notes });
  if (!result.ok) return { result, marks: {} };
  const marks = {};
  input.model.jobs.forEach((job) => job.bullets.forEach((b) => {
    const s = result.bullets[b.id];
    if (s && s.action === 'rewrite') marks[b.id] = markAddedWords(b.text, s.text);
  }));
  const noteText = notes.map((n) => String((n && n.note) || '')).join(' ');
  result.adds.forEach((a, k) => {
    const job = input.model.jobs.find((j) => j.id === a.job);
    marks['add:' + k] = markAddedWords([noteText].concat(job.bullets.map((b) => b.text)).join(' '), a.text);
  });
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

function openFolder_(id) {
  if (!isFolderId_(id)) throw new Error(MESSAGES.notFolder);
  let folder;
  try {
    folder = DriveApp.getFolderById(id);
    folder.getName();
  } catch (e) {
    throw new Error(MESSAGES.folder);
  }
  if (folder.isTrashed()) throw new Error(MESSAGES.folderTrashed);
  if (!canAddTo_(folder)) throw new Error(MESSAGES.folderViewOnly);
  return folder;
}

// DriveApp opens a file's ID as a folder without complaint, so a Doc link
// pasted as the folder is caught by its type. If Drive can't say, it passes.
function isFolderId_(id) {
  try {
    return DriveApp.getFileById(id).getMimeType() === 'application/vnd.google-apps.folder';
  } catch (e) {
    return true;
  }
}

// Viewers and commenters can't save into a folder. Best effort: if Drive
// can't say, the folder is used and Generate reports any problem.
function canAddTo_(folder) {
  try {
    const access = folder.getAccess(Session.getEffectiveUser());
    return access !== DriveApp.Permission.VIEW && access !== DriveApp.Permission.COMMENT;
  } catch (e) {
    return true;
  }
}

// The file name's base when the user hasn't typed one: the resume's first
// line with text (usually the person's name), plus " Resume".
function baseNameFromLines_(lines) {
  const first = lines.map((l) => cleanText_(l.text)).filter(Boolean)[0] || '';
  return suggestBaseName(first);
}

// google.script.run can't pass a Date, so the dialog sends its own local date.
function dateFromParts_(today) {
  if (!today || !today.year) return new Date();
  return new Date(Number(today.year), Number(today.month) - 1, Number(today.day));
}
