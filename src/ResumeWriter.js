/**
 * Shortlist — resume writer (design §9). Copies the resume, applies the
 * approved changes to the copy, and saves a PDF next to it. The original is
 * never changed. On any failure the partial files are trashed.
 */

const DEFAULT_FOLDER_NAME = 'Tailored resumes';

function writeTailored_(settings, input) {
  const original = DriveApp.getFileById(settings.resumeId);
  const folder = outputFolder_(settings, original);
  const f = settings.fileName;
  const name = dedupeName(buildFileName({
    base: f.base || suggestBaseName(original.getName()),
    company: input.company,
    role: input.role,
    includeCompany: f.includeCompany,
    includeRole: f.includeRole,
    dateFormat: f.includeDate ? f.dateFormat : null,
    date: dateFromParts_(input.today),
  }), existingNames_(folder));

  const copy = original.makeCopy(name, folder);
  let pdf = null;
  try {
    const doc = DocumentApp.openById(copy.getId());
    const read = readResume(doc);
    const copyModel = parseResume(read.lines, settings.prefs);
    if (!sameResume(input.model, copyModel)) {
      throw new Error('Your resume changed while you were reviewing. Nothing was created. Start Tailor resume again to use the new version.');
    }
    const plan = planEdits(copyModel, input.decisions);
    plan.rewrites.forEach((r) => replaceText_(read.elements[r.i], r.text, r.marker));
    plan.removals.forEach((i) => removeParagraph_(read.elements[i]));
    doc.saveAndClose();

    pdf = folder.createFile(copy.getAs(MimeType.PDF)).setName(name + '.pdf');
    return { name, docUrl: copy.getUrl(), pdfUrl: pdf.getUrl(), folderUrl: folder.getUrl(), folderName: folder.getName() };
  } catch (e) {
    copy.setTrashed(true);
    if (pdf) pdf.setTrashed(true);
    throw e;
  }
}

function outputFolder_(settings, original) {
  if (settings.folderId) {
    try {
      const chosen = DriveApp.getFolderById(settings.folderId);
      chosen.getName();
      return chosen;
    } catch (e) {
      throw new Error(MESSAGES.folder);
    }
  }
  const parents = original.getParents();
  const parent = parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
  const found = parent.getFoldersByName(DEFAULT_FOLDER_NAME);
  return found.hasNext() ? found.next() : parent.createFolder(DEFAULT_FOLDER_NAME);
}

// Doc and PDF names together, so the pair always gets the same name.
function existingNames_(folder) {
  const names = [];
  const files = folder.getFiles();
  while (files.hasNext()) names.push(files.next().getName().replace(/\.pdf$/i, ''));
  return names;
}

// Risk check S3, method B: insert the new text, then delete the old, so the
// new text takes on the old text's formatting. A typed marker ("• ") stays.
function replaceText_(paragraph, newText, marker) {
  const text = paragraph.editAsText();
  const raw = text.getText();
  const start = textStartAfterMarker(raw, marker);
  text.insertText(start, newText);
  const from = start + newText.length;
  const oldLength = raw.length - start;
  if (oldLength > 0) text.deleteText(from, from + oldLength - 1);
}

// Google Docs can't delete the last paragraph of the body or a table cell, so
// an empty paragraph goes after it first.
function removeParagraph_(paragraph) {
  const parent = paragraph.getParent();
  if (parent.getChildIndex(paragraph) === parent.getNumChildren() - 1) {
    const type = parent.getType();
    if (type === DocumentApp.ElementType.TABLE_CELL) parent.asTableCell().appendParagraph('');
    else parent.asBody().appendParagraph('');
  }
  paragraph.removeFromParent();
}
