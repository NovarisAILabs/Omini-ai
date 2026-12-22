import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHtmlPreview } from './htmlPreview';

const file = (path: string, content: string) => ({ path, content, language: 'text', purpose: 'test' });

test('inlines local CSS and classic JavaScript assets', () => {
  const html = buildHtmlPreview([
    file('site/index.html', '<html><head><link rel="stylesheet" href="./styles.css"></head><body><script src="./app.js"></script></body></html>'),
    file('site/styles.css', 'body { color: red; }'),
    file('site/app.js', 'window.previewReady = true;'),
  ], 'site/index.html');
  assert.match(html, /body \{ color: red; \}/);
  assert.match(html, /window\.previewReady = true/);
  assert.match(html, /connect-src 'none'/);
});

test('does not inline external assets or module scripts', () => {
  const html = buildHtmlPreview([
    file('index.html', '<link rel="stylesheet" href="https://example.com/site.css"><script type="module" src="./main.js"></script>'),
    file('main.js', 'window.shouldNotRun = true;'),
  ], 'index.html');
  assert.doesNotMatch(html, /https:\/\/example\.com\/site\.css/);
  assert.doesNotMatch(html, /window\.shouldNotRun/);
});

test('adds runtime diagnostics bridge and keeps preview network blocked', () => {
  const html = buildHtmlPreview([file('index.html', '<html><body><h1>Preview</h1></body></html>')], 'index.html');
  assert.match(html, /omini-preview-diagnostic/);
  assert.match(html, /unhandledrejection/);
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(html, /sandbox/i);
});

test('returns a safe message when entry HTML is missing', () => {
  assert.equal(buildHtmlPreview([file('main.tsx', 'export default 1')], 'index.html'), '<!doctype html><p>HTML entry file not found.</p>');
});

test('installs diagnostics before generated scripts run', () => {
  const html = buildHtmlPreview([
    file('index.html', '<html><head></head><body><script>throw new Error("early failure")</script></body></html>'),
  ], 'index.html');
  assert.ok(html.indexOf('omini-preview-diagnostic') < html.indexOf('early failure'));
});

test('captures console errors from generated preview code', () => {
  const html = buildHtmlPreview([
    file('index.html', '<html><head></head><body></body></html>'),
  ], 'index.html');
  assert.match(html, /console[.]error =/);
  assert.match(html, /console[.]warn =/);
  assert.match(html, /Console warning:/);
  assert.match(html, /omini-preview-diagnostic/);
});
