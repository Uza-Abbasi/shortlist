/***********************************************
 * Abbasi – Resume Generator (Auto + Manual, robust) – Dual v1.1
 * - One-time: select the 10 key-project bullets and set named range "KEY_PROJECTS"
 * - Generate: duplicate template, delete bullets by reference, rebuild exactly 6
 *   right after “Key projects:” via a stable anchor (works if label is a Paragraph or ListItem)
 * - Modes:
 *   • Auto: keyword scoring picks 6 from your 10
 *   • Manual: you choose 6 from a checklist
 ***********************************************/

/** ——— UI ——— */
function onOpen() {
  DocumentApp.getUi()
    .createMenu("Resume Generator — Dual v1.1")
    .addItem("Set Key Projects Range (one-time)", "setKeyProjectsRange")
    .addItem("Create Resume (Auto / Manual)", "showSidebar")
    .addToUi();
}

function showSidebar() {
  const html = HtmlService.createHtmlOutput(`
    <div style="font-family:Inter,Arial,sans-serif;max-width:760px">
      <h2 style="margin:0 0 10px">Create Tailored Resume</h2>

      <fieldset style="border:1px solid #ddd;padding:12px;margin:0 0 12px;border-radius:8px">
        <legend style="padding:0 6px">Mode</legend>
        <label><input type="radio" name="mode" value="auto" checked> Auto-pick top 6</label>
        &nbsp;&nbsp;&nbsp;
        <label><input type="radio" name="mode" value="manual"> Manually choose 6</label>
      </fieldset>

      <div style="display:grid;grid-template-columns:1fr 1fr; gap:12px;align-items:start">
        <div>
          <label>Company Name</label><br/>
          <input id="company" style="width:100%;padding:8px;margin:6px 0 12px" placeholder="e.g., Flora Food Group"/>
        </div>
        <div>
          <label>Job URL or Description (used in Auto)</label><br/>
          <textarea id="job" rows="6" style="width:100%;padding:8px;margin:6px 0 12px" placeholder="Paste job link or description..."></textarea>
        </div>
      </div>

      <div id="manualBlock" style="display:none;border:1px solid #eee;padding:10px;border-radius:8px;margin:6px 0 12px">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
          <strong>Pick exactly 6 bullets</strong>
          <button type="button" onclick="selectNone()" style="padding:4px 8px">Clear</button>
        </div>
        <div id="manualList" style="max-height:240px;overflow:auto;border:1px solid #f0f0f0;padding:8px;border-radius:6px;font-size:13px;color:#333">
          Loading bullets…
        </div>
        <div id="countMsg" style="margin-top:6px;color:#666;font-size:12px"></div>
      </div>

      <button onclick="go()" style="padding:10px 14px">Generate</button>
      <div id="msg" style="margin-top:12px;color:#555"></div>

      <script>
        const msg = document.getElementById('msg');
        const manualBlock = document.getElementById('manualBlock');
        const manualList  = document.getElementById('manualList');
        const countMsg    = document.getElementById('countMsg');

        function currentMode() {
          return [...document.querySelectorAll('input[name="mode"]')].find(r => r.checked).value;
        }
        function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;');}

        function renderManual(bullets) {
          manualList.innerHTML = bullets.map((t,i) =>
            '<label style="display:block;margin:4px 0">' +
              '<input type="checkbox" class="pick" data-idx="'+i+'"> ' + esc(t) +
            '</label>'
          ).join('');
          updateCount();
          manualList.addEventListener('change', updateCount, { once: true });
        }
        function updateCount() {
          const picked = document.querySelectorAll('.pick:checked').length;
          countMsg.textContent = picked + " selected (need exactly 6)";
          manualList.addEventListener('change', updateCount, { once: true });
        }
        function selectNone() {
          document.querySelectorAll('.pick').forEach(cb => cb.checked = false);
          updateCount();
        }

        // Mode toggle: load bullets for Manual
        document.querySelectorAll('input[name="mode"]').forEach(r => {
          r.addEventListener('change', () => {
            if (currentMode() === 'manual') {
              manualBlock.style.display = '';
              manualList.innerHTML = 'Loading bullets…';
              google.script.run.withSuccessHandler(function(bullets){
                renderManual(bullets);
              }).withFailureHandler(function(e){
                manualList.innerHTML = 'Error: ' + e.message;
              }).getKeyProjectsBullets();
            } else {
              manualBlock.style.display = 'none';
            }
          });
        });

        function go() {
          const company = document.getElementById('company').value.trim();
          const job = document.getElementById('job').value.trim();
          const mode = currentMode();

          if (!company) { msg.textContent = 'Please enter a company name.'; return; }
          if (mode === 'auto' && !job) { msg.textContent = 'Paste a job URL or description for Auto mode.'; return; }

          let selected = [];
          if (mode === 'manual') {
            const picks = [...document.querySelectorAll('.pick:checked')];
            if (picks.length !== 6) { msg.textContent = 'Please pick exactly 6 bullets.'; return; }
            const all = [...document.querySelectorAll('.pick')].map(cb => cb.parentElement.textContent.trim());
            selected = picks.map(cb => all[parseInt(cb.dataset.idx,10)]);
          }

          msg.textContent = 'Working…';
          google.script.run.withSuccessHandler(function(result){
            msg.innerHTML = 'Done!<br/>Doc: <a target="_blank" href="'+result.docUrl+'">'+result.docName+
                            '</a><br/>PDF: <a target="_blank" href="'+result.pdfUrl+'">'+result.pdfName+'</a>';
          }).withFailureHandler(function(err){
            msg.textContent = 'Error: ' + err.message;
          }).generateResume_Dual(company, job, mode, selected);
        }
      </script>
    </div>
  `).setWidth(780).setHeight(620);
  DocumentApp.getUi().showSidebar(html);
}

/** ——— ONE-TIME SETUP ——— */
function setKeyProjectsRange() {
  const doc = DocumentApp.getActiveDocument();
  const sel = doc.getSelection();
  if (!sel) throw new Error('Select the 10 bullets under "Key projects:" first, then run this.');
  const rb = doc.newRange();

  const listItems = [];
  sel.getRangeElements().forEach(re => {
    const el = re.getElement();
    if (!el) return;
    const type = el.getType();
    if (type === DocumentApp.ElementType.LIST_ITEM) {
      listItems.push(el.asListItem());
    } else if (type === DocumentApp.ElementType.TEXT) {
      const p = el.getParent();
      if (p && p.getType() === DocumentApp.ElementType.LIST_ITEM) {
        listItems.push(p.asListItem());
      }
    }
  });

  if (!listItems.length)
    throw new Error('Couldn’t find bullets in the selection. Select only the 10 bullet lines (not the header).');

  // De-dup by reference and keep order
  const seen = new Set();
  listItems.forEach(li => { if (!seen.has(li)) { rb.addElement(li); seen.add(li); } });

  // Replace existing named range(s)
  const existing = doc.getNamedRanges('KEY_PROJECTS');
  for (let i = 0; i < existing.length; i++) existing[i].remove();
  doc.addNamedRange('KEY_PROJECTS', rb.build());

  DocumentApp.getUi().alert('Saved! KEY_PROJECTS range is set. Now run "Create Resume (Auto / Manual)".');
}

/** ——— Manual bullets loader ——— */
function getKeyProjectsBullets() {
  const doc = DocumentApp.getActiveDocument();
  const nrList = doc.getNamedRanges('KEY_PROJECTS');
  if (!nrList || !nrList.length) throw new Error('KEY_PROJECTS named range not found. Run the one-time setup first.');
  const rangeEls = nrList[0].getRange().getRangeElements();

  const texts = [];
  const seen = new Set();
  rangeEls.forEach(re => {
    const el = re.getElement();
    if (!el) return;
    let t = '';
    if (el.getType() === DocumentApp.ElementType.LIST_ITEM) {
      t = el.asListItem().getText();
    } else if (el.getType() === DocumentApp.ElementType.TEXT) {
      const p = el.getParent();
      if (p && p.getType() === DocumentApp.ElementType.LIST_ITEM) {
        t = p.asListItem().getText();
      }
    }
    if (t && !seen.has(t)) { texts.push(t); seen.add(t); }
  });
  return texts;
}

/** ——— MAIN (Auto / Manual) ——— */
function generateResume_Dual(companyName, jobInput, mode, selectedTexts) {
  if (!companyName) throw new Error('Missing company name.');
  if (mode === 'auto' && !jobInput) throw new Error('Auto mode requires a job URL or description.');
  const jobText = (mode === 'auto') ? fetchJobText_(jobInput) : '';

  const templateDoc = DocumentApp.getActiveDocument();
  const templateFile = DriveApp.getFileById(templateDoc.getId());
  const outName = `Abbasi Resume 2025 (${companyName})`;

  const copyFile = templateFile.makeCopy(outName);
  const copyDoc  = DocumentApp.openById(copyFile.getId());
  const body     = copyDoc.getBody();

  // --- Anchor: find the “Key projects:” label (Paragraph OR ListItem)
  const labelEl = findLabelElement_(body, /Key\s*projects?:?\s*$/i);
  if (!labelEl) throw new Error('Could not find the "Key projects" line in the copy.');

  const container = labelEl.getParent(); // Body or TableCell
  let labelIdx = (container.getChildIndex && labelEl) ? container.getChildIndex(labelEl) : -1;
  if (labelIdx < 0) {
    // Fallback: near end
    labelIdx = Math.max(0, container.getNumChildren() - 1);
  }

  // Pull bullets from KEY_PROJECTS in the copy and delete them by reference
  const nrList = copyDoc.getNamedRanges('KEY_PROJECTS');
  if (!nrList || !nrList.length) throw new Error('KEY_PROJECTS named range not found in the copy. Re-run the one-time setup in the TEMPLATE.');
  const rangeEls = nrList[0].getRange().getRangeElements();

  const listItems = [];
  rangeEls.forEach(re => {
    const el = re.getElement();
    if (!el) return;
    if (el.getType() === DocumentApp.ElementType.LIST_ITEM) {
      listItems.push(el.asListItem());
    } else if (el.getType() === DocumentApp.ElementType.TEXT) {
      const p = el.getParent();
      if (p && p.getType() === DocumentApp.ElementType.LIST_ITEM) {
        listItems.push(p.asListItem());
      }
    }
  });
  if (!listItems.length) throw new Error('KEY_PROJECTS range exists but contains no bullets. Reselect and set it again.');

  // Style reference from the first original bullet
  const styleRef = listItems[0];
  const refAttrs = styleRef.getAttributes();
  const refGlyph = styleRef.getGlyphType();
  const refIndentStart = styleRef.getIndentStart();
  const refIndentFirst = styleRef.getIndentFirstLine();

  // Decide which 6 to keep
  const originals = listItems.map(li => li.getText());
  let top6;
  if (mode === 'manual') {
    if (!selectedTexts || selectedTexts.length !== 6) throw new Error('Manual mode requires exactly 6 selected bullets.');
    top6 = selectedTexts.slice(0,6);
  } else {
    top6 = rankTop6_(originals, jobText);
  }

  // DELETE all original bullets by reference (no indices)
  listItems.forEach(li => { try { li.getParent().removeChild(li); } catch(e) {} });

  // Insert a unique anchor paragraph immediately AFTER the label
  const anchorToken = '<<KP-ANCHOR-' + Date.now() + '-' + Math.floor(Math.random()*1e6) + '>>';
  let anchorPara;
  try {
    anchorPara = container.insertParagraph(labelIdx + 1, anchorToken);
  } catch (e) {
    anchorPara = container.appendParagraph(anchorToken);
  }

  // Resolve anchor index safely
  let anchorIndex = (container.getChildIndex && anchorPara) ? container.getChildIndex(anchorPara) : -1;
  if (anchorIndex < 0) {
    anchorPara = container.appendParagraph(anchorToken);
    anchorIndex = container.getChildIndex(anchorPara);
  }

  // Insert the 6 bullets BEFORE the anchor (exact placement)
  for (let i = 0; i < top6.length; i++) {
    const text = top6[i].replace(/^[•●\-•]\s*/, '').trim();
    const li = container.insertListItem(anchorIndex, text);
    li.setAttributes(refAttrs)
      .setGlyphType(refGlyph)
      .setIndentStart(refIndentStart)
      .setIndentFirstLine(refIndentFirst)
      .setSpacingBefore(0).setSpacingAfter(0)
      .setLineSpacing(1.15);
  }

  // Remove the anchor
  container.removeChild(anchorPara);

  copyDoc.saveAndClose();

  const { pdfFile } = placeAndExport_(templateFile, copyFile, outName);
  return { docUrl: copyFile.getUrl(), pdfUrl: pdfFile.getUrl(), docName: outName, pdfName: outName + '.pdf' };
}

/** ——— Utilities ——— */

// Find the “Key projects:” label even if it's a Paragraph OR a ListItem
function findLabelElement_(body, regex) {
  for (let i = 0; i < body.getNumChildren(); i++) {
    const el = body.getChild(i);
    const type = el.getType();
    if (type === DocumentApp.ElementType.PARAGRAPH) {
      const p = el.asParagraph();
      if (regex.test(p.getText())) return p;
    } else if (type === DocumentApp.ElementType.LIST_ITEM) {
      const li = el.asListItem();
      if (regex.test(li.getText())) return li;
    }
  }
  return null;
}

function placeAndExport_(templateFile, copyFile, outName) {
  const parents = templateFile.getParents();
  let parentFolder = null;
  if (parents.hasNext()) parentFolder = parents.next();
  if (parentFolder) {
    try { DriveApp.getRootFolder().removeFile(copyFile); } catch(e) {}
    parentFolder.addFile(copyFile);
  }
  const pdfBlob = copyFile.getAs('application/pdf').setName(outName + '.pdf');
  const pdfFile = parentFolder ? parentFolder.createFile(pdfBlob) : DriveApp.createFile(pdfBlob);
  return { pdfFile };
}

/** ——— Auto scoring ——— */
function rankTop6_(originals, jobText) {
  const jt = (jobText || '').toLowerCase();
  const KW = [
    {k:'strategy', w:5},{k:'strategic', w:4},{k:'transformation', w:5},{k:'chief of staff', w:6},
    {k:'cross-functional', w:4},{k:'program', w:3},{k:'project', w:3},{k:'execution', w:3},
    {k:'financial model', w:5},{k:'profit', w:4},{k:'margin', w:4},
    {k:'sg&a', w:4},{k:'competitor', w:3},{k:'investor', w:2},
    {k:'research', w:3},{k:'consumer', w:3},{k:'software', w:3},{k:'implementation', w:4},
    {k:'process', w:3},{k:'operational', w:4},{k:'efficien', w:3},{k:'quality', w:3},
    {k:'pricing', w:3},{k:'scenario', w:3},{k:'supply chain', w:3},{k:'sop', w:3}
  ];
  function score(t) {
    const n = (t||'').toLowerCase();
    let s = 0;
    // Only count a keyword when the job AND this bullet both mention it
    KW.forEach(({k,w}) => { if (jt.includes(k) && n.includes(k)) s += w; });
    if (/[0-9]+%/.test(t)) s += 2;
    if (/[0-9]/.test(t)) s += 1;
    return s;
  }
  return originals
    .map((t,i)=>({t,i,s:score(t)}))
    .sort((a,b)=>b.s-a.s || a.i-b.i)
    .slice(0,6)
    .map(x=>x.t);
}

/** ——— Job text fetch (Auto mode) ——— */
function fetchJobText_(input) {
  const t = (input || '').trim();
  const isUrl = /^https?:\/\/\S+/i.test(t);
  if (!isUrl) return t;
  try {
    const res = UrlFetchApp.fetch(t, { muteHttpExceptions: true, followRedirects: true });
    return stripHtmlToText_(res.getContentText());
  } catch (e) { return t; }
}
function stripHtmlToText_(html) {
  html = html.replace(/<script[\s\S]*?<\/script>/gi, '')
             .replace(/<style[\s\S]*?<\/style>/gi, '');
  html = html.replace(/<(br|p|div|li|h\d)[^>]*>/gi, '\n');
  return html.replace(/<[^>]+>/g, ' ')
             .replace(/\n\s*\n+/g, '\n')
             .replace(/[ \t]+/g, ' ')
             .trim();
}
