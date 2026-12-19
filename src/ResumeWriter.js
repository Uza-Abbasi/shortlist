/**
 * Shortlist — resume writer (design §9). Copies the resume, applies the
 * approved changes to the copy, and saves a PDF next to it. The original is
 * never changed. On any failure the partial files are trashed.
 */

const DEFAULT_FOLDER_NAME = 'Tailored resumes';

function writeTailored_(settings, input) {
  const original = resumeFile_(settings.resumeId);
  const folder = outputFolder_(settings, original);
  const f = settings.fileName;
  const name = dedupeName(buildFileName({
    base: f.base || baseNameFromLines_(readResume(openResume_(settings.resumeId)).lines),
    company: input.company,
    role: input.role,
    includeCompany: f.includeCompany,
    includeRole: f.includeRole,
    dateFormat: f.includeDate ? f.dateFormat : null,
    date: dateFromParts_(input.today),
  }), existingNames_(folder));

  let copy;
  try {
    copy = original.makeCopy(name, folder);
  } catch (e) {
    // Only an access problem is the chosen folder's fault; anything else keeps Google's message.
    throw settings.folderId && /access denied|permission|forbidden|not found/i.test(String(e && e.message)) ? new Error(MESSAGES.folderWrite) : e;
  }
  let pdf = null;
  try {
    const doc = DocumentApp.openById(copy.getId());
    const read = readResume(doc);
    const copyModel = parseResume(read.lines, settings.prefs);
    if (!sameResume(input.model, copyModel)) {
      throw new Error('Your resume changed while you were reviewing. Nothing was created. Start Tailor resume again to use the new version.');
    }
    applyPlan_(planEdits(copyModel, input.decisions, input.level), read.elements);
    doc.saveAndClose();

    pdf = folder.createFile(copy.getAs(MimeType.PDF)).setName(name + '.pdf');
    return { name, docUrl: copy.getUrl(), pdfUrl: pdf.getUrl(), folderUrl: folder.getUrl(), folderName: folder.getName() };
  } catch (e) {
    // Clean up what was made, but show the first error even if that fails.
    try { copy.setTrashed(true); } catch (ignored) { /* the first error matters more */ }
    try { if (pdf) pdf.setTrashed(true); } catch (ignored) { /* the first error matters more */ }
    throw e;
  }
}

// Rewrites, then adds, then removals. Adds go after rewrites, so a rewritten
// last bullet's look is the one copied, and before removals, so a removed last
// bullet still marks the spot (and the add keeps its cell from emptying). A
// job's adds follow each other in the order they were approved.
function applyPlan_(plan, elements) {
  plan.rewrites.forEach((r) => replaceText_(elements[r.i], r.text, r.marker));
  const lastAdded = {};
  plan.adds.forEach((a) => {
    lastAdded[a.job] = addBulletAfter_(lastAdded[a.job] || elements[a.after], a.text, a.marker);
  });
  plan.removals.forEach((i) => removeParagraph_(elements[i]));
}

// The resume as a Drive file, with Shortlist's message if it was deleted or unshared.
function resumeFile_(id) {
  try {
    return DriveApp.getFileById(id);
  } catch (e) {
    throw new Error(MESSAGES.resume);
  }
}

// Drive's name searches include the trash, so trashed folders and files are
// passed over: a file saved into a trashed folder is deleted after 30 days.
function outputFolder_(settings, original) {
  if (settings.folderId) return openFolder_(settings.folderId);
  const parents = original.getParents();
  const parent = parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
  const here = defaultFolderIn_(parent);
  if (here) return here;
  try {
    return parent.createFolder(DEFAULT_FOLDER_NAME);
  } catch (e) {
    // The resume sits in someone else's folder that this account can't add to.
    const root = DriveApp.getRootFolder();
    return defaultFolderIn_(root) || root.createFolder(DEFAULT_FOLDER_NAME);
  }
}

function defaultFolderIn_(parent) {
  const found = parent.getFoldersByName(DEFAULT_FOLDER_NAME);
  while (found.hasNext()) {
    const f = found.next();
    if (!f.isTrashed()) return f;
  }
  return null;
}

// Doc and PDF names together, so the pair always gets the same name.
function existingNames_(folder) {
  const names = [];
  const files = folder.getFiles();
  while (files.hasNext()) {
    const f = files.next();
    if (!f.isTrashed()) names.push(f.getName().replace(/\.pdf$/i, ''));
  }
  return names;
}

// Risk check S3, method B: insert the new text, then delete the old, so the
// new text takes on the old text's formatting. It goes inside the longest run
// of same-format text that isn't a link, so an oddly formatted first word or a
// linked title isn't copied, and any link is dropped. A typed marker ("• ")
// stays.
function replaceText_(paragraph, newText, marker) {
  const text = paragraph.editAsText();
  const raw = text.getText();
  const start = textStartAfterMarker(raw, marker);
  const runStarts = text.getTextAttributeIndices();
  const linked = runStarts.filter((k) => k < raw.length && text.getLinkUrl(k));
  const at = rewriteInsertAt(runStarts, raw.length, start, linked);
  text.insertText(at, newText);
  if (newText.length) text.setLinkUrl(at, at + newText.length - 1, null);
  const tailFrom = at + newText.length;
  const tailTo = raw.length - 1 + newText.length;
  if (tailTo >= tailFrom) text.deleteText(tailFrom, tailTo);
  if (at > start) text.deleteText(start, at - 1);
}

// Design §9: a copy of the job's last bullet goes right after it, so a list
// item keeps its list, glyph and indent and a paragraph keeps its style. Then
// its text is replaced the way a rewrite is.
function addBulletAfter_(element, text, marker) {
  const parent = element.getParent();
  const at = parent.getChildIndex(element) + 1;
  const copy = element.copy();
  const added = element.getType() === DocumentApp.ElementType.LIST_ITEM
    ? parent.insertListItem(at, copy) : parent.insertParagraph(at, copy);
  replaceText_(added, text, marker);
  return added;
}

// Google Docs can't delete the last paragraph of the body or a table cell, so
// an empty paragraph goes after it first. In a table, the row's minimum height
// is cleared: templates size it for their own content (Swiss: 3.68 in), which
// leaves a gap once lines are removed.
function removeParagraph_(paragraph) {
  const parent = paragraph.getParent();
  const inCell = parent.getType() === DocumentApp.ElementType.TABLE_CELL;
  if (parent.getChildIndex(paragraph) === parent.getNumChildren() - 1) {
    if (inCell) parent.asTableCell().appendParagraph('');
    else parent.asBody().appendParagraph('');
  }
  if (inCell) {
    const row = parent.asTableCell().getParentRow();
    if (row.getMinimumHeight() > 0) row.setMinimumHeight(0);
  }
  paragraph.removeFromParent();
}
