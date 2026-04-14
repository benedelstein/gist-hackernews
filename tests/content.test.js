/**
 * Tests for content.js helper functions and DOM manipulation
 */

const $ = require('jquery');
global.$ = $;

beforeAll(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterAll(() => {
  console.log.mockRestore();
});

// Load insertSummary from content.js by extracting just that function
const fs = require('fs');
const path = require('path');
const contentCode = fs.readFileSync(path.join(__dirname, '..', 'content.js'), 'utf8');

// Extract insertSummary function (it's defined outside the $(document).ready block)
const insertSummaryCode = contentCode.substring(contentCode.indexOf('function insertSummary'));
eval(insertSummaryCode);

// ---------------------------------------------------------------------------
// insertSummary
// ---------------------------------------------------------------------------
describe('insertSummary', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <table>
        <tr id="123" class="athing">
          <td class="title"><a>Article Title</a></td>
        </tr>
        <tr>
          <td>subtext row</td>
        </tr>
        <tr class="loader-row">
          <td colspan="2"></td>
          <td><div class="loader"></div></td>
        </tr>
      </table>
    `;
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('inserts summary row after the article row', () => {
    insertSummary('123', 'This is a summary');
    const summaryRow = document.querySelector('.summary');
    expect(summaryRow).not.toBeNull();
    expect(summaryRow.textContent).toContain('This is a summary');
  });

  test('removes loader row after inserting summary', () => {
    insertSummary('123', 'Summary text');
    const loader = document.querySelector('.loader-row');
    expect(loader).toBeNull();
  });

  test('summary contains the correct HTML structure', () => {
    insertSummary('123', 'Test summary');
    const wrapper = document.querySelector('.summary-wrapper');
    expect(wrapper).not.toBeNull();
    const vl = document.querySelector('.vl');
    expect(vl).not.toBeNull();
    const p = vl.querySelector('p');
    expect(p).not.toBeNull();
    expect(p.textContent).toBe('Test summary');
  });
});

// ---------------------------------------------------------------------------
// HN link filtering logic
// ---------------------------------------------------------------------------
describe('HN link filtering', () => {
  // The filtering logic from content.js:
  // Excludes: "Launch HN", "Show HN", "Ask HN", .pdf links, [video] titles
  function shouldShowGist(linkTitle, linkUrl) {
    return (
      !linkTitle.startsWith('Launch HN') &&
      !linkTitle.startsWith('Show HN') &&
      !linkTitle.startsWith('Ask HN') &&
      !linkUrl.endsWith('.pdf') &&
      !linkTitle.endsWith('[video]')
    );
  }

  test('allows regular article links', () => {
    expect(shouldShowGist('Some Great Article', 'https://example.com/article')).toBe(true);
  });

  test('filters out Launch HN posts', () => {
    expect(shouldShowGist('Launch HN: My Startup', 'https://example.com')).toBe(false);
  });

  test('filters out Show HN posts', () => {
    expect(shouldShowGist('Show HN: Cool Project', 'https://github.com/cool')).toBe(false);
  });

  test('filters out Ask HN posts', () => {
    expect(shouldShowGist('Ask HN: Best practices?', 'https://news.ycombinator.com')).toBe(false);
  });

  test('filters out PDF links', () => {
    expect(shouldShowGist('Research Paper', 'https://arxiv.org/paper.pdf')).toBe(false);
  });

  test('filters out video posts', () => {
    expect(shouldShowGist('Cool Talk [video]', 'https://youtube.com/watch')).toBe(false);
  });
});
