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
    P('Hoboken, NJ · jordan.lee@example.com · (555) 010-0199'),
    P(''),
    P('SUMMARY'),
    P('Strategy and operations analyst with 8 years in homebuilding and consumer foods, focused on pricing, financial modeling and process improvement.'),
    P(''),
    P('EXPERIENCE'),
    P(''),
    P('Northwind Homes — Strategy & Operations Analyst'),
    P('Red Bank, NJ · 2021 – Present'),
    LI('Built weekly operating reviews for the regional leadership team'),
    LI('Coordinated cross-department planning for 12 new communities'),
    LI('Supported the rollout of a new construction scheduling system'),
    P('Key projects:'),
    LI('Conducted consumer research with 1,200 homebuyers to guide product design for 3 new communities'),
    LI('Supported due diligence for a $45M land acquisition, building the financial model used by executives', { inlineFormatting: true }),
    LI('Built product cost models that identified $2.1M in savings across 8 floor plans'),
    LI('Developed pricing and sales pace models used to set base prices in 12 communities'),
    LI('Automated weekly sales reporting in Excel and Power BI, saving 10 hours per week'),
    LI('Led quality improvement initiative that cut warranty claims 20%'),
    P(''),
    P('Fabrikam Foods — Financial Analyst'),
    P('Parsippany, NJ · Jun 2018 – Mar 2021'),
    LI('Built monthly forecasts for a $300M product line'),
    LI('Partnered with supply chain on inventory reduction, freeing $4M in working capital'),
    LI('Created variance analysis dashboards for 5 business units'),
    LI('Coordinated the annual budget process across 14 cost centers'),
    P(''),
    P('Contoso Bank — Analyst Intern'),
    P('New York, NY · Summer 2017'),
    LI('Researched competitor deposit pricing across 20 regional banks'),
    LI('Organized team files and meeting notes'),
    P(''),
    P('EDUCATION'),
    P(''),
    P('State University — B.S. Finance'),
    P('2014 – 2018'),
    LI("Dean's List, 6 semesters"),
    P(''),
    P('SKILLS'),
    P('Excel, Power BI, financial modeling, pricing analysis, Smartsheet'),
  ];
}

module.exports = { P, LI, H, number, fictional };
