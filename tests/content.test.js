const $ = require('jquery');
const fs = require('fs');
const path = require('path');

global.$ = $;

// Stub chrome APIs
global.chrome = {
  runtime: {
    getURL: (p) => `chrome-extension://fake/${p}`,
    sendMessage: jest.fn(),
  },
};

// Extract insertSummary (defined outside jQuery ready block)
const src = fs.readFileSync(path.join(__dirname, '..', 'content.js'), 'utf8');
const fnSrc = src.substring(src.indexOf('function insertSummary'));
(0, eval)(fnSrc);

beforeAll(() => jest.spyOn(console, 'log').mockImplementation());
afterAll(() => console.log.mockRestore());

// ── insertSummary ───────────────────────────────────────────────────────
describe('insertSummary', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <table>
        <tr id="42" class="athing"><td class="title"><a>Title</a></td></tr>
        <tr><td>subtext</td></tr>
        <tr class="loader-row"><td colspan="2"></td><td><div class="loader"></div></td></tr>
      </table>`;
  });

  test('injects a .summary row into the DOM', () => {
    insertSummary('42', 'Hello world');
    expect(document.querySelector('.summary')).not.toBeNull();
    expect(document.querySelector('.summary p').textContent).toBe('Hello world');
  });

  test('removes the loader row', () => {
    insertSummary('42', 'text');
    expect(document.querySelector('.loader-row')).toBeNull();
  });

  test('wraps summary in .summary-wrapper > .vl > p', () => {
    insertSummary('42', 'x');
    expect(document.querySelector('.summary-wrapper .vl p')).not.toBeNull();
  });

  test('handles HTML entities in summary text safely', () => {
    insertSummary('42', 'A &amp; B');
    expect(document.querySelector('.summary p').innerHTML).toContain('A &amp; B');
  });
});

// ── Link filtering logic ────────────────────────────────────────────────
describe('HN link filtering (shouldShowGist)', () => {
  // Mirrors the filter in content.js lines 9-11
  const shouldShow = (title, url) =>
    !title.startsWith('Launch HN') &&
    !title.startsWith('Show HN') &&
    !title.startsWith('Ask HN') &&
    !url.endsWith('.pdf') &&
    !title.endsWith('[video]');

  test('allows normal articles', () => {
    expect(shouldShow('Interesting Thing', 'https://example.com')).toBe(true);
  });

  test.each([
    ['Launch HN: Startup', 'https://x.com'],
    ['Show HN: Demo', 'https://x.com'],
    ['Ask HN: Question?', 'https://x.com'],
  ])('rejects "%s"', (title, url) => {
    expect(shouldShow(title, url)).toBe(false);
  });

  test('rejects PDF links', () => {
    expect(shouldShow('Paper', 'https://arxiv.org/paper.pdf')).toBe(false);
  });

  test('rejects video titles', () => {
    expect(shouldShow('Talk [video]', 'https://yt.com')).toBe(false);
  });
});
