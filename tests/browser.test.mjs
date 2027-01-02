import test from 'node:test';
import assert from 'node:assert/strict';
import { quickLink } from '../src/lib/browser.ts';

test('Artikel gehen an DuckDuckGo, Apps wie YouTube nicht', () => {
  assert.equal(quickLink('https://www.tz.de/sport/a-1.html?x=1&y=ä#z'), 'ddgQuickLink://www.tz.de/sport/a-1.html?x=1&y=%C3%A4#z');
  assert.equal(quickLink('https://www.youtube.com/watch?v=1'), null);
  assert.equal(quickLink('mailto:a@example.com'), null);
});
