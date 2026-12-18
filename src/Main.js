/**
 * Shortlist — menu and entry points.
 */

function onOpen() {
  const ui = DocumentApp.getUi();
  ui.createMenu('Shortlist')
    .addItem('Hello', 'showHello')
    .addSubMenu(ui.createMenu('Risk checks (temporary)')
      .addItem('1. Copy test', 'riskCopyTest')
      .addItem('4. Save Gemini key', 'riskSaveGeminiKey')
      .addItem('Forget Gemini key', 'riskForgetGeminiKey'))
    .addToUi();
}

// Temporary Phase 0 check: proves the menu works and shows Google's
// permission screens. Replaced by Settings and Tailor resume in Phase 3.
function showHello() {
  DocumentApp.getUi().alert('Shortlist is connected.');
}
