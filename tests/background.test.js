const $ = require('jquery');
const fs = require('fs');
const path = require('path');

global.$ = $;

// Stub Readability
global.Readability = class {
  constructor(doc) { this.doc = doc; }
  parse() {
    const title = this.doc.querySelector('title')?.textContent ?? '';
    return { title, content: this.doc.body?.innerHTML ?? '' };
  }
};

// Load articleparsing (dependency)
const parsingCode = fs.readFileSync(path.join(__dirname, '..', 'articleparsing.js'), 'utf8');
(0, eval)(parsingCode);

beforeAll(() => {
  jest.spyOn(console, 'log').mockImplementation();
  jest.spyOn(console, 'error').mockImplementation();
});
afterAll(() => {
  console.log.mockRestore();
  console.error.mockRestore();
});

// ── End-to-end parsing pipeline ─────────────────────────────────────────
describe('article processing pipeline', () => {
  const rawHtml = `<html>
    <head><title>Test Article</title></head>
    <body>
      <nav>Nav</nav>
      <p>This is a real paragraph with enough words to clear the threshold.</p>
      <p>And another paragraph with plenty of words for the test to pass.</p>
      <footer>Footer</footer>
    </body></html>`;

  test('parseDomFromText → simplifyDom → getArticleText produces text', () => {
    const doc = parseDomFromText(rawHtml);
    const article = simplifyDom(doc);
    const articleDoc = parseDomFromText(article.content);
    const text = getArticleText(articleDoc, article.title);

    expect(text).toContain('Test Article');
    expect(text.length).toBeGreaterThan(0);
  });

  test('simplifyDom returns title and content', () => {
    const doc = parseDomFromText(rawHtml);
    const article = simplifyDom(doc);
    expect(article.title).toBe('Test Article');
    expect(article.content).toBeTruthy();
  });
});

// ── cleanText on API-like responses ─────────────────────────────────────
describe('cleanText on GPT responses', () => {
  test('strips "Objective summary:" and URLs from response', () => {
    const raw = 'Objective summary: AI matters. See https://ai.com/report for more.';
    const cleaned = cleanText(raw);
    expect(cleaned).not.toContain('Objective summary:');
    expect(cleaned).not.toContain('https://');
    expect(cleaned).toContain('AI matters.');
  });

  test('preserves full sentences and trims incomplete ones', () => {
    const raw = 'First point. Second point. Third po';
    expect(cleanText(raw)).toBe('First point. Second point.');
  });
});

// ── Message listener contract ───────────────────────────────────────────
describe('chrome message listener', () => {
  test('background.js registers a message listener', () => {
    // Verify the source contains the expected pattern
    const bgCode = fs.readFileSync(path.join(__dirname, '..', 'background.js'), 'utf8');
    expect(bgCode).toContain('chrome.runtime.onMessage.addListener');
  });

  test('listener filters on request.message == "query"', () => {
    const bgCode = fs.readFileSync(path.join(__dirname, '..', 'background.js'), 'utf8');
    expect(bgCode).toContain('request.message == "query"');
  });

  test('listener returns true for async sendResponse', () => {
    // Critical Chrome extension pattern: returning true keeps the
    // message channel open for asynchronous sendResponse calls
    const bgCode = fs.readFileSync(path.join(__dirname, '..', 'background.js'), 'utf8');
    const listenerBlock = bgCode.substring(
      bgCode.indexOf('onMessage.addListener'),
      bgCode.indexOf('async function fetchLink'),
    );
    expect(listenerBlock).toContain('return true');
  });
});

// ── Firestore document shape ────────────────────────────────────────────
describe('writeToFirestore contract', () => {
  test('source writes expected fields to articles collection', () => {
    const bgCode = fs.readFileSync(path.join(__dirname, '..', 'background.js'), 'utf8');
    for (const field of ['title:', 'summary:', 'url:', 'createdTime:', 'userId:']) {
      expect(bgCode).toContain(field);
    }
  });
});
