const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const {
  ARTICLE_LENGTH_THRESHOLD,
  cleanText,
  countWords,
  getArticleText,
  parseDomFromText,
} = require('../articleparsing');

function setupDom(html = '<!doctype html><html><body></body></html>') {
  const dom = new JSDOM(html);
  global.window = dom.window;
  global.document = dom.window.document;
  global.DOMParser = dom.window.DOMParser;
  global.$ = require('jquery');
  return dom;
}

test.afterEach(() => {
  delete global.$;
  delete global.window;
  delete global.document;
  delete global.DOMParser;
});

test('parseDomFromText returns an HTML document', () => {
  setupDom();

  const doc = parseDomFromText('<html><body><h1>Hello</h1><p>World</p></body></html>');

  assert.equal(doc.querySelector('h1').textContent, 'Hello');
  assert.equal(doc.querySelector('p').textContent, 'World');
});

test('cleanText removes prompt prefix, URLs, and trailing incomplete text', () => {
  const cleaned = cleanText(
    'Objective summary: Visit https://example.com/test for details. Trailing fragment without ending punctuation'
  );

  assert.equal(cleaned, ' Visit   for details.');
});

test('countWords normalizes whitespace before counting words', () => {
  assert.equal(countWords('  one   two\n three  '), 2);
});

test('getArticleText builds an outline when headers are followed by valid paragraphs', () => {
  setupDom();

  const doc = parseDomFromText(`
    <html>
      <body>
        <p>Intro paragraph with enough words to count correctly today.</p>
        <h2>First section</h2>
        <p>Section paragraph with enough words to be included as content here.</p>
        <h3>Second section</h3>
        <p>Another paragraph with more than enough words for the parser.</p>
      </body>
    </html>
  `);

  const articleText = getArticleText(doc, 'Example title');

  assert.match(articleText, /^Example title/);
  assert.match(articleText, /Intro paragraph with enough words to count correctly today\./);
  assert.match(articleText, /First section\nSection paragraph with enough words to be included as content here\./);
  assert.match(articleText, /Second section\nAnother paragraph with more than enough words for the parser\./);
});

test('getArticleText falls back to full parse and skips short paragraphs', () => {
  setupDom();

  const doc = parseDomFromText(`
    <html>
      <body>
        <p>tiny text</p>
        <p>This paragraph has enough words to stay in the parsed output cleanly.</p>
        <p>Another valid paragraph that should also appear in the final text.</p>
      </body>
    </html>
  `);

  const articleText = getArticleText(doc, 'Fallback title');

  assert.match(articleText, /^Fallback title/);
  assert.doesNotMatch(articleText, /tiny text/);
  assert.match(articleText, /This paragraph has enough words to stay in the parsed output cleanly\./);
  assert.match(articleText, /Another valid paragraph that should also appear in the final text\./);
});

test('getArticleText trims oversized output to the configured threshold', () => {
  setupDom();

  const longParagraph = 'Long paragraph text '.repeat(180);
  const doc = parseDomFromText(`
    <html>
      <body>
        <p>${longParagraph}</p>
        <p>${longParagraph}</p>
      </body>
    </html>
  `);

  const articleText = getArticleText(doc, 'Length test');

  assert.ok(articleText.length <= ARTICLE_LENGTH_THRESHOLD);
});
