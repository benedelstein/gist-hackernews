/**
 * Tests for articleparsing.js
 *
 * Functions under test: countWords, cleanText, getArticleText, parseDomFromText
 */

// Load jQuery into the jsdom global
const $ = require('jquery');
global.$ = $;

// Suppress console.log noise from the source code
beforeAll(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterAll(() => {
  console.log.mockRestore();
});

// Load the source file — it defines globals on `window` via var/function declarations,
// but since Jest uses strict mode we eval it to populate the global scope.
const fs = require('fs');
const code = fs.readFileSync(require('path').join(__dirname, '..', 'articleparsing.js'), 'utf8');
eval(code);

// ---------------------------------------------------------------------------
// countWords
// ---------------------------------------------------------------------------
describe('countWords', () => {
  test('counts words in a simple sentence', () => {
    expect(countWords('hello world foo bar')).toBe(4);
  });

  test('handles leading and trailing whitespace', () => {
    expect(countWords('  hello world  ')).toBe(2);
  });

  test('collapses multiple spaces', () => {
    expect(countWords('one   two   three')).toBe(3);
  });

  test('handles single word', () => {
    expect(countWords('hello')).toBe(1);
  });

  test('handles newlines in text', () => {
    // newline-replacement only handles "\n " (newline+space), split is on ' '
    expect(countWords('hello world\nand more')).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// cleanText
// ---------------------------------------------------------------------------
describe('cleanText', () => {
  test('removes "Objective summary:" prefix', () => {
    const result = cleanText('Objective summary: This is a test.');
    expect(result).not.toContain('Objective summary:');
    expect(result).toContain('This is a test.');
  });

  test('removes URLs from text', () => {
    const result = cleanText('Visit https://example.com/path?q=1 for more info.');
    expect(result).not.toContain('https://example.com');
    expect(result).toContain('for more info.');
  });

  test('removes http URLs too', () => {
    const result = cleanText('See http://foo.bar/baz end.');
    expect(result).not.toContain('http://foo.bar');
  });

  test('trims trailing incomplete sentence after truncation', () => {
    const result = cleanText('First sentence. Second sentence is cut off here');
    // cleanText trims to last punctuation when trailing text has no ending punctuation
    expect(result).toBe('First sentence.');
  });

  test('trims to last punctuation when text ends mid-word', () => {
    const result = cleanText('Complete sentence. Incomplete sent');
    expect(result).toBe('Complete sentence.');
  });

  test('handles text ending with punctuation (no trim needed)', () => {
    const result = cleanText('All good here.');
    expect(result).toBe('All good here.');
  });

  test('handles text ending with question mark', () => {
    const result = cleanText('Is this good? Maybe not but');
    expect(result).toBe('Is this good?');
  });

  test('handles text ending with exclamation mark', () => {
    const result = cleanText('Wow! This is great but inc');
    // Trims to last punctuation mark ("!")
    expect(result).toBe('Wow!');
  });

  test('removes multiple URLs', () => {
    const result = cleanText('Link https://a.com and https://b.org/path end.');
    expect(result).not.toContain('https://a.com');
    expect(result).not.toContain('https://b.org');
  });
});

// ---------------------------------------------------------------------------
// parseDomFromText
// ---------------------------------------------------------------------------
describe('parseDomFromText', () => {
  test('parses HTML string into a document', () => {
    const doc = parseDomFromText('<html><body><p>Hello</p></body></html>');
    expect(doc).toBeDefined();
    expect(doc.querySelector('p').textContent).toBe('Hello');
  });

  test('handles empty HTML', () => {
    const doc = parseDomFromText('');
    expect(doc).toBeDefined();
  });

  test('parses multiple elements', () => {
    const doc = parseDomFromText('<div><h1>Title</h1><p>Body</p></div>');
    expect(doc.querySelector('h1').textContent).toBe('Title');
    expect(doc.querySelector('p').textContent).toBe('Body');
  });
});

// ---------------------------------------------------------------------------
// getArticleText
// ---------------------------------------------------------------------------
describe('getArticleText', () => {
  function makeDoc(html) {
    return parseDomFromText(html);
  }

  test('extracts paragraphs from simple article (full parse path)', () => {
    const html = `<html><body>
      <p>This is a paragraph with more than six words in it.</p>
      <p>Another paragraph that also has more than six words.</p>
    </body></html>`;
    const doc = makeDoc(html);
    const result = getArticleText(doc, 'Test Title');
    expect(result).toContain('Test Title');
    expect(result).toContain('This is a paragraph with more than six words in it.');
  });

  test('skips short paragraphs below word threshold', () => {
    const html = `<html><body>
      <p>Too short.</p>
      <p>This paragraph has enough words to pass the threshold easily.</p>
    </body></html>`;
    const doc = makeDoc(html);
    const result = getArticleText(doc, 'Title');
    expect(result).not.toContain('Too short.');
    expect(result).toContain('This paragraph has enough words to pass the threshold easily.');
  });

  test('uses outline parse when headers with following paragraphs exist', () => {
    const html = `<html><body>
      <p>This is the introductory paragraph with enough words to count.</p>
      <h2>Section One</h2>
      <p>Content for section one that has more than six words total.</p>
      <h2>Section Two</h2>
      <p>Content for section two that also has more than six words.</p>
    </body></html>`;
    const doc = makeDoc(html);
    const result = getArticleText(doc, 'Outline Article');
    expect(result).toContain('Outline Article');
    expect(result).toContain('Section One');
    expect(result).toContain('Content for section one');
  });

  test('truncates long articles to ARTICLE_LENGTH_THRESHOLD', () => {
    // Build an article longer than 2000 chars
    const longParagraph = 'This is a long paragraph with enough words. '.repeat(100);
    const html = `<html><body><p>${longParagraph}</p></body></html>`;
    const doc = makeDoc(html);
    const result = getArticleText(doc, 'Long Article');
    // cleanText trims to last punctuation, so result should be <= 2000 chars
    expect(result.length).toBeLessThanOrEqual(2000);
  });

  test('includes article title in output', () => {
    const html = '<html><body><p>Some content with more than six words in the paragraph.</p></body></html>';
    const doc = makeDoc(html);
    const result = getArticleText(doc, 'My Great Article');
    expect(result.startsWith('My Great Article')).toBe(true);
  });
});
