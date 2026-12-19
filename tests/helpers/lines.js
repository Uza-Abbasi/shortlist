// Hand-made reader lines for tests, and the fictional resume as lines.
//   P('text')            plain paragraph
//   LI('text')           list item (real Google Docs bullet)
//   H('HEADING2', 'text') styled paragraph
// Options override container or formatting.
function P(text, opts) { return Object.assign({ type: 'paragraph', heading: 'NORMAL', text }, opts); }
function LI(text, opts) { return Object.assign({ type: 'listItem', heading: 'NORMAL', text }, opts); }
function H(heading, text, opts) { return Object.assign({ type: 'paragraph', heading, text }, opts); }

// Adds the line number, container and formatting flag the reader provides.
function number(lines) {
  return lines.map((l, i) => Object.assign({ i, container: 'body', inlineFormatting: false }, l));
}

// The fictional resume (tests/fixtures/fictional-resume.md) as a plain doc:
// section names are bold Normal text, not heading styles.
function fictional() {
  return [
    P('JORDAN LEE'),
    P('Austin, TX · jordan.lee@example.com · (555) 010-0199'),
    P(''),
    P('SUMMARY'),
    P('Product analyst with 8 years in software and online subscriptions, focused on product analytics, experiments and reporting.'),
    P(''),
    P('EXPERIENCE'),
    P(''),
    P('Proseware — Senior Product Analyst'),
    P('Austin, TX · 2021 – Present'),
    LI('Built weekly product health reviews for the engineering leadership team'),
    LI('Coordinated cross-team planning for 12 product launches'),
    LI('Supported the rollout of a new feature flag system'),
    P('Key projects:'),
    LI('Conducted user research with 1,200 customers to guide the redesign of 3 onboarding flows'),
    LI('Supported due diligence for a $45M acquisition, building the revenue model used by executives', { inlineFormatting: true }),
    LI('Built cloud cost models that identified $2.1M in savings across 8 services'),
    LI('Developed pricing and usage models used to set subscription prices in 12 markets'),
    LI('Automated weekly usage reporting in SQL and Looker, saving 10 hours per week'),
    LI('Led reliability initiative that cut support tickets 20%'),
    P(''),
    P('Litware — Data Analyst'),
    P('Seattle, WA · Jun 2018 – Mar 2021'),
    LI('Built monthly revenue forecasts for a $300M subscription business'),
    LI('Partnered with engineering on infrastructure cleanup, freeing $4M in cloud spend'),
    LI('Created self-serve analytics dashboards for 5 product teams'),
    LI('Coordinated the quarterly planning process across 14 engineering teams'),
    P(''),
    P('Relecloud — Software Engineering Intern'),
    P('San Jose, CA · Summer 2017'),
    LI('Researched competitor app features across 20 mobile products'),
    LI('Organized team files and meeting notes'),
    P(''),
    P('EDUCATION'),
    P(''),
    P('State University — B.S. Information Systems'),
    P('2014 – 2018'),
    LI("Dean's List, 6 semesters"),
    P(''),
    P('SKILLS'),
    P('SQL, Python, Looker, A/B testing, Amplitude'),
  ];
}

module.exports = { P, LI, H, number, fictional };
