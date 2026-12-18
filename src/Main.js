/**
 * Shortlist — menu and entry points.
 */

function onOpen() {
  const ui = DocumentApp.getUi();
  ui.createMenu('Shortlist')
    .addItem('Hello', 'showHello')
    .addToUi();
}

// Temporary Phase 0 check: proves the menu works and shows Google's
// permission screens. Replaced by Settings and Tailor resume in Phase 3.
function showHello() {
  DocumentApp.getUi().alert('Shortlist is connected.');
}
