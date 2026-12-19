/**
 * Shortlist — edit plan (pure: no Google services).
 * Turns the approved decisions into the lines the writer rewrites or deletes
 * (design §9), and checks the copy still matches the reviewed resume.
 */

/**
 * @param {object} model      from parseResume (of the copy being edited)
 * @param {{jobs?: Object<string, 'remove'>, bullets?: Object<string, {action: string, text?: string}>,
 *          adds?: Array<{job: string, text: string}>}} decisions  adds in the order the user approved them
 * @param {number|string} level  1 = bullets only (job removals are ignored), 2 = bullets and jobs
 * @return {{rewrites: Array<{i: number, text: string, marker: string}>, removals: number[],
 *           adds: Array<{job: string, after: number, text: string, marker: string}>}}
 *   removals are line numbers, from the bottom up. Each add goes after line `after` (its job's last bullet).
 */
function planEdits(model, decisions, level) {
  const jobDecisions = (decisions && decisions.jobs) || {};
  const bulletDecisions = (decisions && decisions.bullets) || {};
  const rewrites = [];
  const removals = new Set();
  const removedJobs = new Set();

  model.jobs.forEach((job) => {
    if (Number(level) === 2 && jobDecisions[job.id] === 'remove' && !job.locked && job.removable) {
      job.headerLines.forEach((i) => removals.add(i));
      job.labels.forEach((l) => removals.add(l.i));
      job.bullets.forEach((b) => removals.add(b.i));
      (job.extraLines || []).forEach((i) => removals.add(i));
      if (job.trailingBlank !== null && job.trailingBlank !== undefined) removals.add(job.trailingBlank);
      removedJobs.add(job.id);
      return;
    }
    const removed = new Set();
    job.bullets.forEach((b) => {
      const d = bulletDecisions[b.id];
      if (!d) return;
      if (d.action === 'remove') {
        removals.add(b.i);
        removed.add(b.id);
      } else if (d.action === 'rewrite' && /[\p{L}\p{N}]/u.test(String(d.text || ''))) {
        rewrites.push({ i: b.i, text: tidyBulletText_(d.text), marker: b.marker || '' });
      }
    });
    // A label goes only when it had bullets and every one of them is removed.
    job.labels.forEach((l) => {
      if (l.bulletIds.length && l.bulletIds.every((id) => removed.has(id))) removals.add(l.i);
    });
  });

  // Adds go after the job's last bullet, copying its look (design §9).
  const adds = [];
  ((decisions && decisions.adds) || []).forEach((a) => {
    const job = model.jobs.find((j) => j.id === (a && a.job));
    if (!job || removedJobs.has(job.id) || !job.bullets.length || !/[\p{L}\p{N}]/u.test(String(a.text || ''))) return;
    const last = job.bullets[job.bullets.length - 1];
    adds.push({ job: job.id, after: last.i, text: tidyBulletText_(a.text), marker: last.marker || '' });
  });
  return { rewrites, removals: Array.from(removals).sort((a, b) => b - a), adds };
}

// One line, no typed marker in front (the bullet's own marker is kept).
function tidyBulletText_(text) {
  return String(text).replace(/\s+/g, ' ').trim().replace(/^[•\-–*·▪]\s+/, '');
}

/** True if both models have the same jobs and bullets (IDs, headers and text). */
function sameResume(a, b) {
  return JSON.stringify(resumeFingerprint_(a)) === JSON.stringify(resumeFingerprint_(b));
}

function resumeFingerprint_(model) {
  return model.jobs.map((j) => [j.id, j.header, j.bullets.map((b) => [b.id, b.text])]);
}

/** Where the bullet text starts in the paragraph's own text, after a typed marker like "• ". */
function textStartAfterMarker(raw, marker) {
  const glyph = String(marker || '').trim();
  if (!glyph) return 0;
  const at = raw.indexOf(glyph);
  if (at === -1) return 0;
  let start = at + glyph.length;
  while (start < raw.length && /\s/.test(raw[start])) start++;
  return start;
}

/**
 * Where to insert a rewrite so it takes on the look of most of the old text:
 * inside the longest run of same-format text at or after `start`. Google's
 * templates often format the first word differently (a smaller "Lorem"), so
 * inserting at the start would copy the odd one out. Linked runs are passed
 * over, so a rewrite never copies a link's look, unless the whole text is one.
 * @param {number[]} runStarts     Text.getTextAttributeIndices()
 * @param {number[]} linkedStarts  the run starts whose run is a link
 */
function rewriteInsertAt(runStarts, length, start, linkedStarts) {
  const inside = (runStarts || []).filter((s) => s > start && s < length).sort((a, b) => a - b);
  const cuts = [start].concat(inside, [length]);
  const linked = linkedStarts || [];
  const runs = [];
  for (let k = 0; k + 1 < cuts.length; k++) {
    if (cuts[k + 1] > cuts[k]) runs.push([cuts[k], cuts[k + 1]]);
  }
  const plain = runs.filter((r) => !linked.includes(r[0]));
  const best = (plain.length ? plain : runs).reduce((a, r) => (!a || r[1] - r[0] > a[1] - a[0] ? r : a), null);
  if (!best) return start;
  return best[1] - best[0] >= 2 ? best[0] + 1 : best[0];
}
