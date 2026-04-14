const fs = require('fs');
const path = require('path');
const $ = require('jquery');

global.$ = $;

// Stub Readability
global.Readability = class {
  constructor(doc) { this.doc = doc; }
  parse() {
    const title = this.doc.querySelector('title')?.textContent ?? '';
    return { title, content: this.doc.body?.innerHTML ?? '' };
  }
};

// Load source
const code = fs.readFileSync(path.join(__dirname, '..', 'articleparsing.js'), 'utf8');
(0, eval)(code);

// Silence console.log from source
beforeAll(() => jest.spyOn(console, 'log').mockImplementation());
afterAll(() => console.log.mockRestore());

// ── countWords ──────────────────────────────────────────────────────────
describe('countWords', () => {
  test.each([
    ['single word', 'hello', 1],
    ['multiple words', 'one two three four', 4],
    ['extra spaces collapsed', 'one   two   three', 3],
    ['leading/trailing trimmed', '  hello world  ', 2],
    ['empty after trim', '   ', 1], // split('') ⇒ [''] → length 1
  ])('%s → %i', (_label, input, expected) => {
    expect(countWords(input)).toBe(expected);
  });
});

// ── cleanText ───────────────────────────────────────────────────────────
describe('cleanText', () => {
  test('strips "Objective summary:" prefix', () => {
    // trim runs before replace, so the space after "Objective summary:" remains
    expect(cleanText('Objective summary: AI is cool.')).toBe(' AI is cool.');
  });

  test('strips URLs', () => {
    const out = cleanText('See https://example.com/foo?a=1 for info.');
    expect(out).not.toContain('https://');
    expect(out).toContain('for info.');
  });

  test('truncates to last sentence boundary', () => {
    expect(cleanText('Done. Half sent')).toBe('Done.');
  });

  test('no truncation when text ends on punctuation', () => {
    expect(cleanText('All done.')).toBe('All done.');
  });

  test('picks the latest punctuation mark among . ? !', () => {
    expect(cleanText('Really? Yes! But then')).toBe('Really? Yes!');
  });

  test('returns empty string for empty input', () => {
    expect(cleanText('')).toBe('');
  });
});

// ── parseDomFromText ────────────────────────────────────────────────────
describe('parseDomFromText', () => {
  test('returns a Document with parsed elements', () => {
    const doc = parseDomFromText('<p>Hi</p>');
    expect(doc.querySelector('p').textContent).toBe('Hi');
  });

  test('handles nested structure', () => {
    const doc = parseDomFromText('<div><ul><li>A</li><li>B</li></ul></div>');
    expect(doc.querySelectorAll('li')).toHaveLength(2);
  });
});

// ── getArticleText ──────────────────────────────────────────────────────
describe('getArticleText', () => {
  const doc = (html) => parseDomFromText(html);

  test('prepends the article title', () => {
    const result = getArticleText(
      doc('<p>Enough words here to clear the threshold easily.</p>'),
      'My Title',
    );
    expect(result).toMatch(/^My Title/);
  });

  test('full-parse: includes paragraphs above word threshold', () => {
    const result = getArticleText(
      doc('<p>Short.</p><p>This paragraph has many words and passes the threshold.</p>'),
      'T',
    );
    expect(result).toContain('This paragraph has many words');
    expect(result).not.toContain('Short.');
  });

  test('outline-parse: triggers when header+paragraph pairs exist', () => {
    const html = `
      <h2>Intro</h2><p>First section body that is long enough to count.</p>
      <h2>Details</h2><p>Second section body also long enough to count here.</p>`;
    const result = getArticleText(doc(html), 'Title');
    expect(result).toContain('Intro');
    expect(result).toContain('Details');
  });

  test('truncates to ARTICLE_LENGTH_THRESHOLD (2000 chars)', () => {
    const long = '<p>' + 'word '.repeat(600) + '</p>';
    const result = getArticleText(doc(long), 'T');
    expect(result.length).toBeLessThanOrEqual(2000);
  });

  test('applies cleanText to final output', () => {
    const html = '<p>Summary at https://example.com/x and enough words to pass.</p>';
    const result = getArticleText(doc(html), 'T');
    expect(result).not.toContain('https://');
  });
});
