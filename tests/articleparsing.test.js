/**
 * Tests for articleparsing.js — loaded via module.exports.
 */
const $ = require('jquery');
global.$ = $;

// Stub Readability (used by simplifyDom)
global.Readability = class Readability {
  constructor(doc) { this.doc = doc; }
  parse() {
    const title = this.doc.querySelector('title')?.textContent ?? '';
    return { title, content: this.doc.body?.innerHTML ?? '' };
  }
};

const {
  parseDomFromText,
  simplifyDom,
  getArticleText,
  cleanText,
  countWords,
  PARAGRAPH_WORDCOUNT_THRESHOLD,
  ARTICLE_LENGTH_THRESHOLD,
} = require('../articleparsing');

beforeAll(() => jest.spyOn(console, 'log').mockImplementation());
afterAll(() => console.log.mockRestore());

// ── countWords ──────────────────────────────────────────────────────────
describe('countWords', () => {
  test.each([
    ['one', 1],
    ['one two three', 3],
    ['  spaced  out  ', 2],
    ['one   two   three', 3],
  ])('countWords(%j) → %i', (input, expected) => {
    expect(countWords(input)).toBe(expected);
  });
});

// ── cleanText ───────────────────────────────────────────────────────────
describe('cleanText', () => {
  test('removes "Objective summary:" prefix', () => {
    const result = cleanText('Objective summary: This is good.');
    expect(result).not.toContain('Objective summary:');
    expect(result).toContain('This is good.');
  });

  test('removes http and https URLs', () => {
    const result = cleanText('Visit https://example.com/page?q=1 and http://foo.org/bar today.');
    expect(result).not.toMatch(/https?:\/\//);
    expect(result).toContain('today.');
  });

  test('truncates to last sentence when text ends mid-sentence', () => {
    expect(cleanText('Complete. Incom')).toBe('Complete.');
  });

  test('keeps text intact when it ends with punctuation', () => {
    expect(cleanText('All good.')).toBe('All good.');
    expect(cleanText('Really?')).toBe('Really?');
    expect(cleanText('Wow!')).toBe('Wow!');
  });

  test('picks the latest punctuation among . ? !', () => {
    expect(cleanText('A. B? C! trailing')).toBe('A. B? C!');
  });

  test('returns empty string for empty input', () => {
    expect(cleanText('')).toBe('');
  });
});

// ── parseDomFromText ────────────────────────────────────────────────────
describe('parseDomFromText', () => {
  test('parses HTML into a Document', () => {
    const doc = parseDomFromText('<p>Hello</p>');
    expect(doc.querySelector('p').textContent).toBe('Hello');
  });

  test('handles multiple nested elements', () => {
    const doc = parseDomFromText('<ul><li>A</li><li>B</li><li>C</li></ul>');
    expect(doc.querySelectorAll('li')).toHaveLength(3);
  });

  test('returns a document even for empty string', () => {
    const doc = parseDomFromText('');
    expect(doc).toBeDefined();
    expect(doc.body).toBeDefined();
  });
});

// ── simplifyDom ─────────────────────────────────────────────────────────
describe('simplifyDom', () => {
  test('returns object with title and content', () => {
    const doc = parseDomFromText('<html><head><title>Hello</title></head><body><p>World</p></body></html>');
    const result = simplifyDom(doc);
    expect(result).toHaveProperty('title', 'Hello');
    expect(result).toHaveProperty('content');
    expect(result.content).toContain('World');
  });
});

// ── getArticleText ──────────────────────────────────────────────────────
describe('getArticleText', () => {
  const doc = (html) => parseDomFromText(html);
  const longEnough = 'This sentence has more than six words easily';

  test('prepends the article title', () => {
    const result = getArticleText(doc(`<p>${longEnough}</p>`), 'My Title');
    expect(result).toMatch(/^My Title/);
  });

  test('full-parse path: includes long paragraphs, skips short ones', () => {
    const result = getArticleText(
      doc(`<p>Short.</p><p>${longEnough}</p>`),
      'T',
    );
    expect(result).toContain(longEnough);
    expect(result).not.toContain('Short.');
  });

  test('outline-parse path: triggers with header+paragraph pairs', () => {
    const html = `
      <h2>Section A</h2><p>${longEnough} in section A content here.</p>
      <h2>Section B</h2><p>${longEnough} in section B content here.</p>`;
    const result = getArticleText(doc(html), 'Title');
    expect(result).toContain('Section A');
    expect(result).toContain('Section B');
  });

  test('outline-parse: skips header pairs where paragraph is too short', () => {
    const html = `
      <h2>Good</h2><p>${longEnough} with plenty of words here.</p>
      <h2>Bad</h2><p>Tiny.</p>`;
    const result = getArticleText(doc(html), 'T');
    expect(result).toContain('Good');
    expect(result).not.toContain('Bad');
  });

  test('truncates articles longer than ARTICLE_LENGTH_THRESHOLD', () => {
    const longParagraph = (longEnough + '. ').repeat(100);
    const result = getArticleText(doc(`<p>${longParagraph}</p>`), 'T');
    expect(result.length).toBeLessThanOrEqual(ARTICLE_LENGTH_THRESHOLD);
  });

  test('applies cleanText — strips URLs from final output', () => {
    const html = `<p>Read more at https://example.com/article and ${longEnough}.</p>`;
    const result = getArticleText(doc(html), 'T');
    expect(result).not.toContain('https://');
  });
});

// ── Constants ───────────────────────────────────────────────────────────
describe('constants', () => {
  test('PARAGRAPH_WORDCOUNT_THRESHOLD is 6', () => {
    expect(PARAGRAPH_WORDCOUNT_THRESHOLD).toBe(6);
  });

  test('ARTICLE_LENGTH_THRESHOLD is 2000', () => {
    expect(ARTICLE_LENGTH_THRESHOLD).toBe(2000);
  });
});
