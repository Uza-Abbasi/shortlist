/**
 * Shortlist — prompt builder (pure: no Google services).
 * Builds the prompt of design §7. The same text goes to any chatbot (copy-paste)
 * and to Gemini.
 */

const PROMPT_INTRO = 'You are helping tailor a resume to a job posting. Suggest changes; the person will approve each one.';

const PROMPT_RULES_START = [
  '1. Never invent facts. Keep every number, tool and result exactly as in the original.\n' +
  '   Never make the person\'s role sound bigger: keep words like "supported", "assisted",\n' +
  '   "conducted" or "contributed" unless the original says they led or owned it.\n' +
  '   You may reword and use the posting\'s language when it accurately describes the same work.',
  '2. Match the person\'s writing style as shown in their bullets: same tense, similar length,\n' +
  '   same way of starting bullets, same punctuation and number style ("$2.1M" stays "$2.1M").\n' +
  '   Prefer plain, specific wording. New words are fine when they describe the work more\n' +
  '   precisely or match the posting.',
  '3. For every bullet, choose keep, rewrite or remove. Mention every bullet ID exactly once.',
];
const PROMPT_RULE_JOBS = {
  1: '4. Do not suggest removing any job.',
  2: '4. You may suggest removing a whole job, except jobs marked ALWAYS KEEP.',
};
const PROMPT_RULES_MIDDLE = [
  '5. Give a reason for each choice in under 15 words.',
  '7. In "gaps", list up to 5 requirements from the posting that the resume doesn\'t show,\n' +
  '   each under 15 words.',
];
const PROMPT_RULE_CUT_FIRST = {
  1: '6. In "cut_first", list up to 6 kept bullets to cut if the person needs space,\n' +
    '   least important first.',
  2: '6. In "cut_first", list up to 6 kept jobs or bullets to cut if the person needs space,\n' +
    '   least important first.',
};
const PROMPT_RULE_NOTES = 'Use the ADDITIONAL EXPERIENCE notes to write new bullets under\n' +
  '   the best-fitting job in "add". Use only facts from the notes.';
const PROMPT_RULE_ONLY_JSON = 'Reply with ONLY the JSON below. No other text.';
const PROMPT_BACKGROUND = 'BACKGROUND (the rest of the resume: use it for context and gaps, but don\'t suggest changes to it)';

/**
 * @param {{model, jobDescription: string, company?: string, role?: string, level: number,
 *          notes?: Array<{requirement: string, note: string}>}} input
 * @return {string}
 */
function buildPrompt(input) {
  const level = Number(input.level) === 2 ? 2 : 1; // Settings stores it as text; unknown means bullets only
  const notes = (input.notes || []).filter((n) => n && String(n.note || '').trim());

  const rules = PROMPT_RULES_START.concat([PROMPT_RULE_JOBS[level]], PROMPT_RULES_MIDDLE);
  rules.splice(rules.indexOf(PROMPT_RULES_MIDDLE[0]) + 1, 0, PROMPT_RULE_CUT_FIRST[level]);
  if (notes.length) rules.push('8. ' + PROMPT_RULE_NOTES);
  rules.push((rules.length + 1) + '. ' + PROMPT_RULE_ONLY_JSON);

  const out = [
    PROMPT_INTRO,
    '',
    'RULES',
    rules.join('\n'),
    '',
    'REPLY FORMAT',
    replyFormat_(level, notes.length > 0),
    '',
    'RESUME',
    input.model.jobs.map(resumeJob_).join('\n\n'),
    '',
  ];
  const background = input.model.background || [];
  if (background.length) {
    out.push(PROMPT_BACKGROUND, background.map((sec) => [sec.heading].concat(sec.lines).join('\n')).join('\n\n'), '');
  }
  out.push('JOB POSTING');
  const company = String(input.company || '').trim();
  const role = String(input.role || '').trim();
  if (company) out.push('Company: ' + company);
  if (role) out.push('Role: ' + role);
  if (company || role) out.push('');
  out.push(String(input.jobDescription || '').trim());

  if (notes.length) {
    out.push('', 'ADDITIONAL EXPERIENCE');
    notes.forEach((n) => out.push('- For gap "' + String(n.requirement).trim() + '": ' + String(n.note).trim()));
  }
  return out.join('\n') + '\n';
}

function replyFormat_(level, hasNotes) {
  return [
    level === 1 ? '{"jobs":[],' : '{"jobs":[{"id":"J#","action":"remove","reason":"..."}],',
    ' "bullets":[{"id":"J#.B#","action":"keep|rewrite|remove","text":"(rewrite only)","reason":"..."}],',
    hasNotes ? ' "add":[{"job":"J#","text":"...","reason":"..."}],' : ' "add":[],',
    ' "gaps":[{"requirement":"...","reason":"..."}],',
    level === 1 ? ' "cut_first":["J#.B#"]}' : ' "cut_first":["J#.B#","J#"]}',
  ].join('\n');
}

// One job: its header, then labels (unnumbered, for context) and bullets in
// document order, then any lines under the last bullet (unnumbered).
function resumeJob_(job) {
  const keep = job.locked || !job.removable ? '  (ALWAYS KEEP)' : '';
  const lines = ['[' + job.id + '] ' + job.header + keep];
  const labelBefore = {};
  job.labels.forEach((l) => { if (l.bulletIds.length) labelBefore[l.bulletIds[0]] = l.text; });
  job.bullets.forEach((b) => {
    if (labelBefore[b.id]) lines.push('  ' + labelBefore[b.id]);
    lines.push('  [' + b.id + '] ' + b.text);
  });
  (job.extras || []).forEach((t) => lines.push('  ' + t));
  return lines.join('\n');
}

/** Sent when a reply couldn't be read, to ask the chatbot for the JSON again. */
function buildFixupMessage() {
  return 'I couldn\'t read your last reply. Reply again with ONLY the JSON in the REPLY FORMAT from my ' +
    'first message: start with { and end with }, with no other text before or after it.';
}
