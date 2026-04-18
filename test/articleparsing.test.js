const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const Readability = require('../Readability');
const {
  ARTICLE_LENGTH_THRESHOLD,
  cleanText,
  countWords,
  getArticleText,
  parseDomFromText,
  simplifyDom,
} = require('../articleparsing');

const originalConsoleLog = console.log;

function setupDom(html = '<!doctype html><html><body></body></html>') {
  const dom = new JSDOM(html, { url: 'https://example.com/article' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.DOMParser = dom.window.DOMParser;
  global.$ = require('jquery');
  global.Readability = Readability;
  return dom;
}

test.beforeEach(() => {
  console.log = () => {};
});

test.afterEach(() => {
  console.log = originalConsoleLog;
  delete global.$;
  delete global.window;
  delete global.document;
  delete global.DOMParser;
  delete global.Readability;
});

test('parseDomFromText returns an HTML document', () => {
  setupDom();

  const doc = parseDomFromText('<html><body><h1>Hello</h1><p>World</p></body></html>');

  assert.equal(doc.querySelector('h1').textContent, 'Hello');
  assert.equal(doc.querySelector('p').textContent, 'World');
});

test('simplifyDom extracts the main article content with Readability', () => {
  setupDom();

  const doc = parseDomFromText(`
    <html>
      <head><title>Readable title</title></head>
      <body>
        <nav><a href="/home">Home</a></nav>
        <article>
          <h1>Readable title</h1>
          <p>This is the first paragraph of the main article content.</p>
          <p>This is the second paragraph with enough text to be retained.</p>
        </article>
        <aside>Sign up for our newsletter</aside>
      </body>
    </html>
  `);

  const article = simplifyDom(doc);

  assert.equal(article.title, 'Readable title');
  assert.match(article.content, /first paragraph of the main article content/);
  assert.match(article.content, /second paragraph with enough text to be retained/);
});

test('cleanText removes prompt prefix, URLs, and trailing incomplete text', () => {
  const cleaned = cleanText(
    'Objective summary: Visit https://example.com/test for details. Trailing fragment without ending punctuation'
  );

  assert.equal(cleaned, ' Visit   for details.');
});

test('cleanText keeps completed text when it already ends with punctuation', () => {
  const cleaned = cleanText('Finished sentence!');

  assert.equal(cleaned, 'Finished sentence!');
});

test('countWords normalizes whitespace before counting words', () => {
  assert.equal(countWords('  one   two\n three  '), 2);
});

test('countWords returns one for a non-empty single token', () => {
  assert.equal(countWords('word'), 1);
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

test('getArticleText keeps only the first valid intro paragraph in outline mode', () => {
  setupDom();

  const doc = parseDomFromText(`
    <html>
      <body>
        <p>First qualifying intro paragraph with plenty of words for inclusion.</p>
        <p>Second qualifying intro paragraph that should not be duplicated.</p>
        <h2>Section title</h2>
        <p>Section body paragraph with enough words to keep in output.</p>
      </body>
    </html>
  `);

  const articleText = getArticleText(doc, 'Outline intro test');

  assert.match(articleText, /First qualifying intro paragraph with plenty of words for inclusion\./);
  assert.doesNotMatch(articleText, /Second qualifying intro paragraph that should not be duplicated\./);
});

test('getArticleText skips short section paragraphs in outline mode', () => {
  setupDom();

  const doc = parseDomFromText(`
    <html>
      <body>
        <p>Intro paragraph with enough words to count correctly today.</p>
        <h2>Short section</h2>
        <p>too short here</p>
        <h2>Long section</h2>
        <p>This paragraph definitely has enough words to survive the filter.</p>
      </body>
    </html>
  `);

  const articleText = getArticleText(doc, 'Outline filter test');

  assert.doesNotMatch(articleText, /Short section\ntoo short here/);
  assert.match(articleText, /Long section\nThis paragraph definitely has enough words to survive the filter\./);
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
