import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDraft, extractJson, readEml } from '../src/services/emailDraft.js';

test('parses clean JSON', () => {
  const { draft, missing } = normalizeDraft('{"title":"SaaS Summit","organizer":"SaaS Org","eventUrl":"https://x.com/a","date":"2026-12-20","startTime":"09:30","endTime":"17:00","venue":"Bangalore","agenda":"Keynote"}');
  assert.equal(draft.title, 'SaaS Summit');
  assert.equal(draft.date, '2026-12-20');
  assert.deepEqual(missing, []);
});

test('handles code fences and extra chatter', () => {
  const { draft } = normalizeDraft('Here you go:\n```json\n{"title":"A","organizer":"B","date":"2026-12-20"}\n```\nDone.');
  assert.equal(draft.title, 'A');
});

test('drops invalid fields instead of failing', () => {
  const { draft, missing } = normalizeDraft('{"title":"A","organizer":"B","date":"20 Dec 2026","startTime":"morning","eventUrl":"not a url","venue":null}');
  assert.equal(draft.title, 'A');
  assert.equal(draft.date, null);
  assert.equal(draft.startTime, null);
  assert.equal(draft.eventUrl, null);
  assert.ok(missing.includes('date') && missing.includes('venue'));
});

test('garbage output gives an empty draft', () => {
  assert.equal(normalizeDraft('I cannot help with that').empty, true);
  assert.equal(normalizeDraft('').empty, true);
  assert.equal(extractJson('{broken'), null);
});

test('reads a .eml file', async () => {
  const eml = 'From: Events <events@saasorg.com>\r\nTo: a@b.com\r\nSubject: Invitation: SaaS Summit\r\nContent-Type: text/plain\r\n\r\nJoin us on 20 December at Bangalore.';
  const text = await readEml(Buffer.from(eml));
  assert.match(text, /Subject: Invitation: SaaS Summit/);
  assert.match(text, /20 December/);
});
