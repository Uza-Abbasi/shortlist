/**
 * Phase 1 risk checks (design §12). Temporary: deleted once the findings
 * are recorded in docs/risk-checks.md.
 */

const RISK_GEMINI_MODEL = 'gemini-3.8-flash';
const RISK_GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/';
const RISK_PROMPT = 'Reply with a JSON object containing a short greeting and the number 42.';

// Dev-only results page at the web app's /dev URL. Only the owner can open
// it (manifest webapp.access = MYSELF), so Claude can read check results in
// the browser instead of from dialogs.
function doGet(e) {
  const p = e.parameter;
  let result;
  try {
    if (p.action === 'dump' && p.compact) result = riskCompact_(riskDump_(p.doc));
    else if (p.action === 'dump') result = riskDump_(p.doc);
    else if (p.action === 'format') result = riskFormat_(p.doc);
    else if (p.action === 'gemini') result = riskGemini_(p.model || RISK_GEMINI_MODEL);
    else result = { error: 'Unknown action. Use dump, format or gemini.' };
  } catch (err) {
    result = { error: String((err && err.stack) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(result, null, 1))
    .setMimeType(ContentService.MimeType.JSON);
}

// S1: can a dialog write to the clipboard?
function riskCopyTest() {
  const html = HtmlService.createHtmlOutputFromFile('ui/RiskClipboard').setWidth(520).setHeight(440);
  DocumentApp.getUi().showModalDialog(html, 'Risk check 1: copying');
}

// S2: the raw lines the reader sees, to become parser fixtures.
function riskDump_(docId) {
  const doc = DocumentApp.openById(docId);
  return { name: doc.getName(), lines: riskReadLines_(doc.getBody()) };
}

// One line per element: index | type | heading | container | bold/italic | text
function riskCompact_(dump) {
  return {
    name: dump.name,
    lines: dump.lines.map(function (l) {
      const s = l.style || {};
      return [l.i, l.type + (l.glyph ? ':' + l.glyph + l.nesting : ''), l.heading || '', l.container,
        'b' + (s.bold || '-')[0] + ' i' + (s.italic || '-')[0], l.text === undefined ? '' : l.text].join(' | ');
    }),
  };
}

// S3: replace and add bullets in a copy, then compare with an untouched bullet.
function riskFormat_(docId) {
  const source = DocumentApp.openById(docId);
  const copyFile = DriveApp.getFileById(docId).makeCopy('Shortlist formatting test – ' + source.getName());
  let doc = DocumentApp.openById(copyFile.getId());
  const items = riskListItems_(doc.getBody()).filter(function (li) {
    return li.getText().trim().length > 20;
  });
  if (items.length < 3) {
    return { error: 'Need at least three bullets with text in that doc.', copyUrl: copyFile.getUrl() };
  }
  const untouchedText = items[2].getText();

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

  // Reopen so we compare what was actually saved.
  doc = DocumentApp.openById(copyFile.getId());
  const all = riskListItems_(doc.getBody());
  function find(prefix) {
    return all.filter(function (li) { return li.getText().indexOf(prefix) === 0; })[0];
  }
  return {
    copyUrl: copyFile.getUrl(),
    untouched: riskDescribeItem_(find(untouchedText)),
    methodA: riskDescribeItem_(find('REWRITTEN (method A)')),
    methodB: riskDescribeItem_(find('REWRITTEN (method B)')),
    added: riskDescribeItem_(find('ADDED:')),
  };
}

// S4: save the key from the menu; the test itself runs from the results page.
function riskSaveGeminiKey() {
  const ui = DocumentApp.getUi();
  const res = ui.prompt(
    'Save Gemini key',
    'Paste your free Gemini API key from Google AI Studio. It is saved only in your private script settings.',
    ui.ButtonSet.OK_CANCEL
  );
  if (res.getSelectedButton() !== ui.Button.OK) return;
  PropertiesService.getUserProperties().setProperty('GEMINI_KEY', res.getResponseText().trim());
  ui.alert('Gemini key saved.');
}

function riskForgetGeminiKey() {
  PropertiesService.getUserProperties().deleteProperty('GEMINI_KEY');
  DocumentApp.getUi().alert('Gemini key removed from your script settings.');
}

function riskGemini_(model) {
  const key = PropertiesService.getUserProperties().getProperty('GEMINI_KEY');
  if (!key) return { error: 'No key saved. Use Shortlist → Risk checks → 4. Save Gemini key.' };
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
  return {
    model: model,
    models: riskListModels_(key),
    A_generateContent_responseSchema: riskCallGemini_(key, 'models/' + model + ':generateContent', {
      contents: [{ parts: [{ text: RISK_PROMPT }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: openApiSchema },
    }),
    B_generateContent_responseJsonSchema: riskCallGemini_(key, 'models/' + model + ':generateContent', {
      contents: [{ parts: [{ text: RISK_PROMPT }] }],
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: jsonSchema },
    }),
    C_interactions_response_format: riskCallGemini_(key, 'interactions', {
      model: model,
      input: RISK_PROMPT,
      response_format: { type: 'text', mime_type: 'application/json', schema: jsonSchema },
    }, { 'Api-Revision': '2026-05-20' }),
  };
}

function riskListModels_(key) {
  const res = UrlFetchApp.fetch(RISK_GEMINI_BASE + 'models?pageSize=200', {
    headers: { 'x-goog-api-key': key },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) {
    return { http: res.getResponseCode(), body: res.getContentText().slice(0, 400) };
  }
  return (JSON.parse(res.getContentText()).models || []).map(function (m) {
    return m.name + ' [' + (m.supportedGenerationMethods || []).join(', ') + ']';
  });
}

function riskCallGemini_(key, path, body, extraHeaders) {
  const started = Date.now();
  const res = UrlFetchApp.fetch(RISK_GEMINI_BASE + path, {
    method: 'post',
    contentType: 'application/json',
    headers: Object.assign({ 'x-goog-api-key': key }, extraHeaders || {}),
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
  });
  const text = res.getContentText();
  let answer = text.slice(0, 800);
  try {
    answer = JSON.parse(text).candidates[0].content.parts.map(function (p) { return p.text; }).join('');
  } catch (e) {
    // Not a generateContent reply; keep the raw start instead.
  }
  return { http: res.getResponseCode(), ms: Date.now() - started, answer: answer };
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

function riskDescribeItem_(li) {
  if (!li) return null;
  const t = li.editAsText();
  return {
    text: li.getText().slice(0, 50),
    font: t.getFontFamily(0),
    size: t.getFontSize(0),
    color: t.getForegroundColor(0),
    bold: t.isBold(0),
    italic: t.isItalic(0),
    styleRuns: t.getTextAttributeIndices().length,
    glyph: String(li.getGlyphType()),
    nesting: li.getNestingLevel(),
    listId: li.getListId(),
    indentStart: li.getIndentStart(),
    indentFirstLine: li.getIndentFirstLine(),
    spacingBefore: li.getSpacingBefore(),
    spacingAfter: li.getSpacingAfter(),
    lineSpacing: li.getLineSpacing(),
  };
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
