/**
 * Shortlist — menu and dialogs.
 */

function onOpen() {
  DocumentApp.getUi().createMenu('Shortlist')
    .addItem('Tailor resume', 'showTailor')
    .addItem('Settings', 'showSettings')
    .addToUi();
}

function showSettings() {
  requireAllPermissions_();
  showDialog_('ui/Settings', 'Shortlist settings', 760, 780);
}

function showTailor() {
  requireAllPermissions_();
  showDialog_('ui/Tailor', 'Tailor resume', 1040, 800);
}

// Google's consent screen has a checkbox per permission, so someone can grant
// only some. If any is missing, this ends the run and Google asks for it
// again, instead of a dialog failing partway through (design §3, step 3).
function requireAllPermissions_() {
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
}

function showDialog_(file, title, width, height) {
  const html = HtmlService.createTemplateFromFile(file).evaluate().setWidth(width).setHeight(height);
  DocumentApp.getUi().showModalDialog(html, title);
}

/** For dialog templates: <?!= includeHtml('ui/Styles') ?> */
function includeHtml(file) {
  return HtmlService.createHtmlOutputFromFile(file).getContent();
}
