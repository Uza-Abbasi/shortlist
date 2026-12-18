/**
 * Phase 1 risk checks (design §12). Temporary: deleted once the findings
 * are recorded in docs/risk-checks.md.
 */

const RISK_GEMINI_MODEL = 'gemini-3.8-flash';
const RISK_GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/';
const RISK_PROMPT = 'Reply with a JSON object containing a short greeting and the number 42.';

// S1: can a dialog write to the clipboard?
function riskCopyTest() {
  const html = HtmlService.createHtmlOutputFromFile('ui/RiskClipboard').setWidth(520).setHeight(440);
  DocumentApp.getUi().showModalDialog(html, 'Risk check 1: copying');
}

// S2: show the raw lines the reader sees, to become parser fixtures.
function riskDumpLines() {
  const doc = riskOpenDocFromPrompt_('Dump resume lines');
  if (!doc) return;
  const lines = riskReadLines_(doc.getBody());
  const json = JSON.stringify({ name: doc.getName(), lines: lines }, null, 1);
  riskShowText_('Lines in ' + doc.getName() + ' (' + lines.length + ')', json);
}

// S3: replace and add bullets in a copy, then compare formatting by eye.
function riskFormattingTest() {
  const source = riskOpenDocFromPrompt_('Formatting test');
  if (!source) return;
  const copyFile = DriveApp.getFileById(source.getId()).makeCopy('Shortlist formatting test – ' + source.getName());
  const doc = DocumentApp.openById(copyFile.getId());
  const items = riskListItems_(doc.getBody()).filter(function (li) {
    return li.getText().trim().length > 20;
  });
  if (items.length < 2) {
    DocumentApp.getUi().alert('Need at least two bullets with text in that doc.');
    return;
  }

  // Method A: setText, then reapply the first character's attributes.
  riskSetTextKeepingStyle_(items[0], 'REWRITTEN (method A): this bullet text was replaced to test formatting');

  // Method B: insert the new text before the old, then delete the old.
  const textB = items[1].editAsText();
  const oldLength = textB.getText().length;
  const newB = 'REWRITTEN (method B): this bullet text was replaced to test formatting';
  textB.insertText(0, newB);
  textB.deleteText(newB.length, newB.length + oldLength - 1);

  // Add: copy the last bullet of the same list and insert it after.
  const sameList = riskListItems_(doc.getBody()).filter(function (li) {
    return li.getListId() === items[0].getListId();
  });
  const last = sameList[sameList.length - 1];
  const parent = last.getParent();
  const added = parent.insertListItem(parent.getChildIndex(last) + 1, last.copy());
  riskSetTextKeepingStyle_(added, 'ADDED: a new bullet copied from the last bullet in this list');

  doc.saveAndClose();
  riskShowText_('Formatting test copy', 'Open this copy and compare the three changed bullets with their neighbors:\n\n' + copyFile.getUrl());
}

// S4: which Gemini models and request shapes work with a free key?
function riskGeminiTest() {
  const ui = DocumentApp.getUi();
  const props = PropertiesService.getUserProperties();
  let key = props.getProperty('GEMINI_KEY');
  if (!key) {
    const res = ui.prompt(
      'Gemini test',
      'Paste your free Gemini API key from Google AI Studio. It is saved only in your private script settings.',
      ui.ButtonSet.OK_CANCEL
    );
    if (res.getSelectedButton() !== ui.Button.OK) return;
    key = res.getResponseText().trim();
    props.setProperty('GEMINI_KEY', key);
  }

  const jsonSchema = {
    type: 'object',
    properties: { greeting: { type: 'string' }, number: { type: 'integer' } },
    required: ['greeting', 'number'],
  };
  const openApiSchema = {
    type: 'OBJECT',
    properties: { greeting: { type: 'STRING' }, number: { type: 'INTEGER' } },
    required: ['greeting', 'number'],
  };
  const report = [riskListModels_(key)];
  report.push(riskCallGemini_(key, 'A. generateContent + responseSchema', 'models/' + RISK_GEMINI_MODEL + ':generateContent', {
    contents: [{ parts: [{ text: RISK_PROMPT }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: openApiSchema },
  }));
  report.push(riskCallGemini_(key, 'B. generateContent + responseJsonSchema', 'models/' + RISK_GEMINI_MODEL + ':generateContent', {
    contents: [{ parts: [{ text: RISK_PROMPT }] }],
    generationConfig: { responseMimeType: 'application/json', responseJsonSchema: jsonSchema },
  }));
  report.push(riskCallGemini_(key, 'C. interactions + response_format', 'interactions', {
    model: RISK_GEMINI_MODEL,
    input: RISK_PROMPT,
    response_format: { type: 'text', mime_type: 'application/json', schema: jsonSchema },
  }, { 'Api-Revision': '2026-05-20' }));
  riskShowText_('Gemini test results', report.join('\n\n'));
}

function riskForgetGeminiKey() {
  PropertiesService.getUserProperties().deleteProperty('GEMINI_KEY');
  DocumentApp.getUi().alert('Gemini key removed from your script settings.');
}

function riskListModels_(key) {
  const res = UrlFetchApp.fetch(RISK_GEMINI_BASE + 'models?pageSize=200', {
    headers: { 'x-goog-api-key': key },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) {
    return 'MODELS LIST: HTTP ' + res.getResponseCode() + '\n' + res.getContentText().slice(0, 400);
  }
  const models = (JSON.parse(res.getContentText()).models || []).filter(function (m) {
    return /flash/.test(m.name);
  });
  return 'MODELS LIST (flash only):\n' + models.map(function (m) {
    return m.name + '  [' + (m.supportedGenerationMethods || []).join(', ') + ']';
  }).join('\n');
}

function riskCallGemini_(key, label, path, body, extraHeaders) {
  const started = Date.now();
  const res = UrlFetchApp.fetch(RISK_GEMINI_BASE + path, {
    method: 'post',
    contentType: 'application/json',
    headers: Object.assign({ 'x-goog-api-key': key }, extraHeaders || {}),
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
  });
  const ms = Date.now() - started;
  const text = res.getContentText();
  let answer = text.slice(0, 600);
  try {
    const parts = JSON.parse(text).candidates[0].content.parts;
    answer = parts.map(function (p) { return p.text; }).join('');
  } catch (e) {
    // Not a generateContent reply; show the raw start instead.
  }
  return label + ': HTTP ' + res.getResponseCode() + ' in ' + ms + ' ms\n' + answer;
}

// Reads every paragraph and list item, including inside table cells.
function riskReadLines_(container, path, out) {
  out = out || [];
  path = path || 'body';
  for (let i = 0; i < container.getNumChildren(); i++) {
    const el = container.getChild(i);
    const type = el.getType();
    if (type === DocumentApp.ElementType.PARAGRAPH || type === DocumentApp.ElementType.LIST_ITEM) {
      const isItem = type === DocumentApp.ElementType.LIST_ITEM;
      const p = isItem ? el.asListItem() : el.asParagraph();
      const line = {
        i: out.length,
        type: isItem ? 'listItem' : 'paragraph',
        text: p.getText(),
        heading: String(p.getHeading()),
        container: path,
        style: riskTextStyle_(p.editAsText()),
      };
      if (isItem) {
        line.nesting = p.getNestingLevel();
        line.glyph = String(p.getGlyphType());
        line.listId = p.getListId();
      }
      out.push(line);
    } else if (type === DocumentApp.ElementType.TABLE) {
      const table = el.asTable();
      for (let r = 0; r < table.getNumRows(); r++) {
        const row = table.getRow(r);
        for (let c = 0; c < row.getNumCells(); c++) {
          riskReadLines_(row.getCell(c), path + '>t' + i + '.r' + r + '.c' + c, out);
        }
      }
    } else {
      out.push({ i: out.length, type: String(type), container: path });
    }
  }
  return out;
}

// Summarizes whether bold/italic/underline cover none, some or all of the text.
function riskTextStyle_(text) {
  if (!text.getText().length) return {};
  const starts = text.getTextAttributeIndices();
  const style = { font: text.getFontFamily(0), size: text.getFontSize(0) };
  [['bold', 'isBold'], ['italic', 'isItalic'], ['underline', 'isUnderline']].forEach(function (pair) {
    const values = starts.map(function (s) { return !!text[pair[1]](s); });
    style[pair[0]] = values.every(Boolean) ? 'all' : values.some(Boolean) ? 'some' : 'none';
  });
  return style;
}

function riskSetTextKeepingStyle_(item, newText) {
  const text = item.editAsText();
  const attrs = text.getText().length ? text.getAttributes(0) : {};
  item.setText(newText);
  const kept = {};
  Object.keys(attrs).forEach(function (k) {
    if (attrs[k] !== null) kept[k] = attrs[k];
  });
  item.editAsText().setAttributes(0, newText.length - 1, kept);
}

function riskListItems_(body) {
  const items = [];
  let found = body.findElement(DocumentApp.ElementType.LIST_ITEM);
  while (found) {
    items.push(found.getElement().asListItem());
    found = body.findElement(DocumentApp.ElementType.LIST_ITEM, found);
  }
  return items;
}

function riskOpenDocFromPrompt_(title) {
  const ui = DocumentApp.getUi();
  const res = ui.prompt(title, 'Paste the link to a Google Doc:', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return null;
  const url = res.getResponseText();
  const match = url.match(/\/d\/([\w-]{20,})/) || url.match(/[?&]id=([\w-]{20,})/);
  if (!match) {
    ui.alert("That doesn't look like a Google Docs link.");
    return null;
  }
  return DocumentApp.openById(match[1]);
}

function riskShowText_(title, text) {
  const template = HtmlService.createTemplateFromFile('ui/RiskText');
  template.text = text;
  DocumentApp.getUi().showModalDialog(template.evaluate().setWidth(720).setHeight(540), title);
}
