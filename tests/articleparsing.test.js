/**
 * @jest-environment jsdom
 */

const $ = require('jquery');
const fs = require('fs');
const path = require('path');

// Load articleparsing.js functions into the global scope
const scriptContent = fs.readFileSync(path.join(__dirname, '..', 'articleparsing.js'), 'utf8');

// Make jQuery and console available globally before evaluating
global.$ = $;
global.console = console;

// Suppress console.log noise from the source code
beforeAll(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterAll(() => {
  console.log.mockRestore();
});

// Evaluate the script to define the functions globally
eval(scriptContent);

// ──────────────────────────────────────────────
// countWords
// ──────────────────────────────────────────────
describe('countWords', () => {
  test('counts words in a simple sentence', () => {
    expect(countWords('hello world foo bar')).toBe(4);
  });

  test('handles extra whitespace', () => {
    expect(countWords('  hello   world  ')).toBe(2);
  });

  test('handles single word', () => {
    expect(countWords('hello')).toBe(1);
  });

  test('handles newlines between words', () => {
    // countWords splits on spaces only; newline-separated words are not split
    expect(countWords('hello\nworld')).toBe(1);
    // newline+space gets normalized to just newline, still one "word"
    expect(countWords('hello\n world')).toBe(1);
  });

  test('handles empty string', () => {
    // edge case: splitting empty string gives [''] which has length 1
    expect(countWords('')).toBe(1);
  });
});

// ──────────────────────────────────────────────
// cleanText
// ──────────────────────────────────────────────
describe('cleanText', () => {
  test('removes URLs from text', () => {
    const input = 'Check out https://example.com for more info.';
    const result = cleanText(input);
    expect(result).not.toContain('https://example.com');
    expect(result).toContain('Check out');
  });

  test('removes http URLs', () => {
    const input = 'Visit http://foo.org/path?q=1 now.';
    const result = cleanText(input);
    expect(result).not.toContain('http://foo.org');
  });

  test('removes "Objective summary:" prefix', () => {
    const input = 'Objective summary: This is the summary.';
    const result = cleanText(input);
    expect(result).not.toContain('Objective summary:');
    expect(result).toContain('This is the summary.');
  });

  test('trims trailing incomplete sentence', () => {
    const input = 'First sentence. Second sentence starts but';
    const result = cleanText(input);
    expect(result).toBe('First sentence.');
  });

  test('preserves text ending with punctuation', () => {
    const input = 'This is complete.';
    const result = cleanText(input);
    expect(result).toBe('This is complete.');
  });

  test('handles text ending with question mark', () => {
    const input = 'Is this complete?';
    const result = cleanText(input);
    expect(result).toBe('Is this complete?');
  });

  test('handles text ending with exclamation mark', () => {
    const input = 'This is great!';
    const result = cleanText(input);
    expect(result).toBe('This is great!');
  });

  test('keeps last complete sentence when trailing text exists', () => {
    const input = 'Sentence one. Sentence two? Incomplete trailing';
    const result = cleanText(input);
    expect(result).toBe('Sentence one. Sentence two?');
  });

  test('handles multiple URLs in text', () => {
    const input = 'See https://a.com and https://b.org for details.';
    const result = cleanText(input);
    expect(result).not.toContain('https://a.com');
    expect(result).not.toContain('https://b.org');
    expect(result).toContain('for details.');
  });
});

// ──────────────────────────────────────────────
// parseDomFromText
// ──────────────────────────────────────────────
describe('parseDomFromText', () => {
  test('parses HTML string into a document', () => {
    const html = '<html><body><p>Hello</p></body></html>';
    const doc = parseDomFromText(html);
    expect(doc).toBeDefined();
    expect(doc.querySelector('p').textContent).toBe('Hello');
  });

  test('handles multiple elements', () => {
    const html = '<html><body><h1>Title</h1><p>Body</p></body></html>';
    const doc = parseDomFromText(html);
    expect(doc.querySelector('h1').textContent).toBe('Title');
    expect(doc.querySelector('p').textContent).toBe('Body');
  });
});

// ──────────────────────────────────────────────
// getArticleText
// ──────────────────────────────────────────────
describe('getArticleText', () => {
  test('extracts paragraphs from unstructured HTML (full parse)', () => {
    const html = `<html><body>
      <p>This is a paragraph with enough words to pass the threshold easily.</p>
      <p>Short.</p>
      <p>Another long paragraph that should be included in the final output text.</p>
    </body></html>`;
    const doc = parseDomFromText(html);
    const result = getArticleText(doc, 'Test Article');
    expect(result).toContain('Test Article');
    expect(result).toContain('This is a paragraph with enough words to pass the threshold easily.');
    expect(result).toContain('Another long paragraph that should be included in the final output text.');
    // Short paragraph should be excluded
    expect(result).not.toContain('Short.');
  });

  test('extracts structured article with headers', () => {
    const html = `<html><body>
      <p>An intro paragraph with more than six words in it for sure.</p>
      <h2>Section One</h2>
      <p>This section has enough words to pass the minimum word count threshold.</p>
      <h2>Section Two</h2>
      <p>Second section also has plenty of words for the threshold check.</p>
    </body></html>`;
    const doc = parseDomFromText(html);
    const result = getArticleText(doc, 'Structured Article');
    expect(result).toContain('Structured Article');
    expect(result).toContain('Section One');
    expect(result).toContain('Section Two');
  });

  test('truncates long articles to ARTICLE_LENGTH_THRESHOLD', () => {
    const longParagraph = 'This is a word. '.repeat(300); // ~4800 chars
    const html = `<html><body><p>${longParagraph}</p></body></html>`;
    const doc = parseDomFromText(html);
    const result = getArticleText(doc, 'Long Article');
    expect(result.length).toBeLessThanOrEqual(2000);
  });

  test('filters out short paragraphs', () => {
    const html = `<html><body>
      <p>Too short</p>
      <p>Also short</p>
      <p>This paragraph definitely has more than six words in it.</p>
    </body></html>`;
    const doc = parseDomFromText(html);
    const result = getArticleText(doc, 'Title');
    expect(result).not.toContain('Too short');
    expect(result).not.toContain('Also short');
    expect(result).toContain('This paragraph definitely has more than six words in it.');
  });

  test('applies cleanText to output', () => {
    const html = `<html><body>
      <p>Visit https://example.com for more information about this topic and details.</p>
    </body></html>`;
    const doc = parseDomFromText(html);
    const result = getArticleText(doc, 'Title');
    expect(result).not.toContain('https://example.com');
  });
});
