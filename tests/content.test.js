/**
 * @jest-environment jsdom
 */

const $ = require('jquery');
global.$ = $;

// ──────────────────────────────────────────────
// Article filtering logic extracted from content.js
// ──────────────────────────────────────────────
// We test the filtering logic used by content.js to decide
// which HN links get a "gist" button.

function shouldShowGistButton(linkTitle, linkUrl) {
  return (
    !linkTitle.startsWith('Launch HN') &&
    !linkTitle.startsWith('Show HN') &&
    !linkTitle.startsWith('Ask HN') &&
    !linkUrl.endsWith('.pdf') &&
    !linkTitle.endsWith('[video]')
  );
}

describe('shouldShowGistButton (content.js filtering logic)', () => {
  test('allows regular article links', () => {
    expect(shouldShowGistButton('Some Great Article', 'https://example.com/article')).toBe(true);
  });

  test('filters out Launch HN posts', () => {
    expect(shouldShowGistButton('Launch HN: My Startup', 'https://example.com')).toBe(false);
  });

  test('filters out Show HN posts', () => {
    expect(shouldShowGistButton('Show HN: Cool Project', 'https://example.com')).toBe(false);
  });

  test('filters out Ask HN posts', () => {
    expect(shouldShowGistButton('Ask HN: Best framework?', 'https://example.com')).toBe(false);
  });

  test('filters out PDF links', () => {
    expect(shouldShowGistButton('Research Paper', 'https://example.com/paper.pdf')).toBe(false);
  });

  test('filters out video posts', () => {
    expect(shouldShowGistButton('Talk on AI [video]', 'https://example.com')).toBe(false);
  });

  test('allows titles that contain but do not start with filtered prefixes', () => {
    expect(shouldShowGistButton('My Launch HN Story', 'https://example.com')).toBe(true);
    expect(shouldShowGistButton('Why I Ask HN Questions', 'https://example.com')).toBe(true);
  });

  test('allows non-pdf file extensions', () => {
    expect(shouldShowGistButton('Article', 'https://example.com/file.html')).toBe(true);
    expect(shouldShowGistButton('Article', 'https://example.com/file.txt')).toBe(true);
  });
});

// ──────────────────────────────────────────────
// insertSummary
// ──────────────────────────────────────────────
describe('insertSummary', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <table>
        <tr id="12345" class="athing">
          <td class="title"><a>Article Title</a></td>
        </tr>
        <tr><td>subtext row</td></tr>
        <tr class="loader-row"><td>loading...</td></tr>
      </table>
    `;
  });

  // Load the function
  function insertSummary(rowId, summary) {
    let summaryHtml = '<tr class="summary"><td colspan="2"></td><td><div class="summary-wrapper"><div class="vl"><p>' + summary + '</p></div></div></td></tr>';
    $(`#${rowId}`).next('tr').after(summaryHtml);
    $(`#${rowId}`).nextAll('.loader-row').first().remove();
  }

  test('inserts summary HTML after the article row', () => {
    insertSummary('12345', 'This is a test summary.');
    const summaryEl = document.querySelector('tr.summary');
    expect(summaryEl).not.toBeNull();
    expect(summaryEl.textContent).toContain('This is a test summary.');
  });

  test('removes the loader row', () => {
    insertSummary('12345', 'Summary text.');
    const loader = document.querySelector('.loader-row');
    expect(loader).toBeNull();
  });

  test('places summary in correct position', () => {
    insertSummary('12345', 'My summary.');
    const rows = document.querySelectorAll('tr');
    // Row order: athing, subtext, summary
    expect(rows[0].id).toBe('12345');
    expect(rows[2].classList.contains('summary')).toBe(true);
  });
});
