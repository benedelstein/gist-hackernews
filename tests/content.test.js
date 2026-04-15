/**
 * Tests for content.js — insertSummary via module.exports,
 * plus behavioral tests for the HN page DOM manipulation.
 */
const $ = require('jquery');
global.$ = $;

const { insertSummary } = require('../content');

beforeAll(() => jest.spyOn(console, 'log').mockImplementation());
afterAll(() => console.log.mockRestore());

// ── insertSummary ───────────────────────────────────────────────────────
describe('insertSummary', () => {
  const setupDOM = () => {
    document.body.innerHTML = `
      <table>
        <tr id="100" class="athing"><td class="title"><a>Article</a></td></tr>
        <tr><td>subtext</td></tr>
        <tr class="loader-row"><td colspan="2"></td><td><div class="loader"></div></td></tr>
      </table>`;
  };

  beforeEach(setupDOM);
  afterEach(() => { document.body.innerHTML = ''; });

  test('inserts a summary row with the given text', () => {
    insertSummary('100', 'Great article summary');
    const p = document.querySelector('.summary p');
    expect(p).not.toBeNull();
    expect(p.textContent).toBe('Great article summary');
  });

  test('removes the loader row', () => {
    expect(document.querySelector('.loader-row')).not.toBeNull();
    insertSummary('100', 'text');
    expect(document.querySelector('.loader-row')).toBeNull();
  });

  test('creates the expected wrapper structure: .summary-wrapper > .vl > p', () => {
    insertSummary('100', 'test');
    const wrapper = document.querySelector('.summary-wrapper');
    expect(wrapper).not.toBeNull();
    expect(wrapper.querySelector('.vl')).not.toBeNull();
    expect(wrapper.querySelector('.vl p')).not.toBeNull();
  });

  test('places summary row after the subtext row', () => {
    insertSummary('100', 'text');
    const articleRow = document.getElementById('100');
    const subtextRow = articleRow.nextElementSibling;
    const summaryRow = subtextRow.nextElementSibling;
    expect(summaryRow.classList.contains('summary')).toBe(true);
  });

  test('calling twice replaces nothing — both summaries coexist', () => {
    insertSummary('100', 'first');
    insertSummary('100', 'second');
    const summaries = document.querySelectorAll('.summary');
    expect(summaries.length).toBe(2);
  });
});

// ── HN link filtering ──────────────────────────────────────────────────
// The content script filters which HN rows get a gist button.
// We test the exact conditions from content.js lines 9-11.
describe('HN link filtering conditions', () => {
  const shouldShowGist = (title, url) =>
    !title.startsWith('Launch HN') &&
    !title.startsWith('Show HN') &&
    !title.startsWith('Ask HN') &&
    !url.endsWith('.pdf') &&
    !title.endsWith('[video]');

  test('allows regular articles', () => {
    expect(shouldShowGist('How Databases Work', 'https://example.com/db')).toBe(true);
  });

  test.each([
    ['Launch HN: My Startup', 'https://x.com'],
    ['Show HN: Side Project', 'https://github.com/x'],
    ['Ask HN: Best editor?', 'https://news.ycombinator.com/item?id=1'],
  ])('rejects HN meta post: %s', (title, url) => {
    expect(shouldShowGist(title, url)).toBe(false);
  });

  test('rejects PDF links regardless of title', () => {
    expect(shouldShowGist('Interesting Paper', 'https://arxiv.org/paper.pdf')).toBe(false);
  });

  test('rejects video posts', () => {
    expect(shouldShowGist('Conference Talk [video]', 'https://youtube.com/watch?v=x')).toBe(false);
  });

  test('allows titles that merely contain "Show HN" mid-string', () => {
    expect(shouldShowGist('Why I Show HN posts matter', 'https://blog.com')).toBe(true);
  });
});
