/**
 * Shortlist — menu and entry points.
 */

function onOpen() {
  const ui = DocumentApp.getUi();
  ui.createMenu('Shortlist')
    .addItem('Hello', 'showHello')
    .addSubMenu(ui.createMenu('Risk checks (temporary)')
      .addItem('1. Copy test', 'riskCopyTest')
      .addItem('2. Dump resume lines', 'riskDumpLines')
      .addItem('3. Formatting test', 'riskFormattingTest')
      .addItem('4. Gemini test', 'riskGeminiTest')
      .addItem('Forget Gemini key', 'riskForgetGeminiKey'))
    .addToUi();
}

// Temporary Phase 0 check: proves the menu works and shows Google's
// permission screens. Replaced by Settings and Tailor resume in Phase 3.
function showHello() {
  DocumentApp.getUi().alert('Shortlist is connected.');
}
