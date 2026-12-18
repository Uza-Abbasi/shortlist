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
  showDialog_('ui/Settings', 'Shortlist settings', 760, 780);
}

function showTailor() {
  showDialog_('ui/Tailor', 'Tailor resume', 1040, 800);
}

function showDialog_(file, title, width, height) {
  const html = HtmlService.createTemplateFromFile(file).evaluate().setWidth(width).setHeight(height);
  DocumentApp.getUi().showModalDialog(html, title);
}

/** For dialog templates: <?!= includeHtml('ui/Styles') ?> */
function includeHtml(file) {
  return HtmlService.createHtmlOutputFromFile(file).getContent();
}
