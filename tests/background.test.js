/**
 * Tests for background.js — actual function execution with mocked externals.
 */
const $ = require('jquery');
global.$ = $;

// ── Mock Readability ────────────────────────────────────────────────────
global.Readability = class Readability {
  constructor(doc) { this.doc = doc; }
  parse() {
    const title = this.doc.querySelector('title')?.textContent ?? 'Untitled';
    return { title, content: this.doc.body?.innerHTML ?? '' };
  }
};

// ── Mock Firebase ───────────────────────────────────────────────────────
const mockFirestore = {
  collection: jest.fn(() => mockFirestore),
  doc: jest.fn(() => mockFirestore),
  add: jest.fn(() => Promise.resolve({ id: 'mock-doc-id' })),
  set: jest.fn(() => Promise.resolve()),
  update: jest.fn(() => Promise.resolve()),
  get: jest.fn(() => Promise.resolve({ exists: true, data: () => ({}) })),
};

global.firebase = {
  initializeApp: jest.fn(),
  auth: jest.fn(() => ({
    signInAnonymously: jest.fn(() => Promise.resolve()),
    onAuthStateChanged: jest.fn(),
    currentUser: {
      uid: 'test-uid',
      getIdToken: jest.fn(() => Promise.resolve('mock-token')),
    },
  })),
  firestore: Object.assign(jest.fn(() => mockFirestore), {
    FieldValue: {
      serverTimestamp: jest.fn(() => 'mock-timestamp'),
      increment: jest.fn((n) => n),
    },
  }),
};

// ── Mock Chrome APIs ────────────────────────────────────────────────────
global.chrome = {
  runtime: {
    onMessage: { addListener: jest.fn() },
    sendMessage: jest.fn(),
  },
};

// ── Load articleparsing and expose as globals (background.js expects them) ──
const articleparsing = require('../articleparsing');
global.parseDomFromText = articleparsing.parseDomFromText;
global.simplifyDom = articleparsing.simplifyDom;
global.getArticleText = articleparsing.getArticleText;
global.cleanText = articleparsing.cleanText;

const { parseDomFromText } = articleparsing;
const { handleRequest, getSummary } = require('../background');

beforeAll(() => {
  jest.spyOn(console, 'log').mockImplementation();
  jest.spyOn(console, 'error').mockImplementation();
});
afterAll(() => {
  console.log.mockRestore();
  console.error.mockRestore();
});

// ── handleRequest ───────────────────────────────────────────────────────
describe('handleRequest', () => {
  beforeEach(() => {
    // Mock fetch for getSummary's POST call
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ response: 'This is the AI summary.' }),
      }),
    );
  });

  afterEach(() => {
    delete global.fetch;
  });

  test('processes a document through the full pipeline and returns a summary', async () => {
    const html = `<html>
      <head><title>Test Article</title></head>
      <body><p>This is a long enough paragraph to pass the word threshold easily.</p></body>
    </html>`;
    const doc = parseDomFromText(html);
    const summary = await handleRequest(doc, 'https://example.com/article');

    expect(summary).toBe('This is the AI summary.');
  });

  test('calls fetch with the correct endpoint and auth token', async () => {
    const html = '<html><head><title>T</title></head><body><p>Enough words here to pass threshold.</p></body></html>';
    const doc = parseDomFromText(html);
    await handleRequest(doc, 'https://example.com');

    expect(global.fetch).toHaveBeenCalledWith(
      'https://us-central1-summarizer-3bca9.cloudfunctions.net/gpt',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'Authorization': 'Bearer mock-token',
        }),
      }),
    );
  });

  test('sends article text and URL in the request body', async () => {
    const html = '<html><head><title>T</title></head><body><p>Enough words here to pass the threshold.</p></body></html>';
    const doc = parseDomFromText(html);
    await handleRequest(doc, 'https://example.com/test');

    const callArgs = global.fetch.mock.calls[0];
    const body = JSON.parse(callArgs[1].body);
    expect(body).toHaveProperty('text');
    expect(body).toHaveProperty('url', 'https://example.com/test');
    expect(body.text).toContain('T'); // title
  });

  test('applies cleanText to the API response', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ response: 'Objective summary: Good stuff. Trailing junk' }),
      }),
    );

    const html = '<html><head><title>T</title></head><body><p>Words enough to pass the threshold check.</p></body></html>';
    const doc = parseDomFromText(html);
    const summary = await handleRequest(doc, 'https://example.com');

    expect(summary).not.toContain('Objective summary:');
    expect(summary).toContain('Good stuff.');
  });
});

// ── getSummary ──────────────────────────────────────────────────────────
describe('getSummary', () => {
  test('throws when fetch response is not ok', async () => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: false, status: 500 }));

    await expect(
      getSummary('some text', 'title', 'https://example.com'),
    ).rejects.toThrow('fetch failed');
  });

  afterEach(() => {
    delete global.fetch;
  });
});

// ── chrome.runtime.onMessage registration ───────────────────────────────
describe('message listener registration', () => {
  test('background.js registers exactly one onMessage listener', () => {
    expect(chrome.runtime.onMessage.addListener).toHaveBeenCalledTimes(1);
  });

  test('the listener is a function', () => {
    const listener = chrome.runtime.onMessage.addListener.mock.calls[0][0];
    expect(typeof listener).toBe('function');
  });

  test('listener returns true for "query" messages (async response)', () => {
    const listener = chrome.runtime.onMessage.addListener.mock.calls[0][0];
    const sendResponse = jest.fn();
    const result = listener({ message: 'query', articleUrl: 'https://x.com', rowId: '1' }, {}, sendResponse);
    expect(result).toBe(true);
  });

  test('listener ignores non-query messages', () => {
    const listener = chrome.runtime.onMessage.addListener.mock.calls[0][0];
    const sendResponse = jest.fn();
    const result = listener({ message: 'other' }, {}, sendResponse);
    expect(result).toBeUndefined();
  });
});
