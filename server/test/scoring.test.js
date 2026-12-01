import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreSeries } from '../src/services/scoring.js';

const fb = (pairs) => pairs.map(([rating, attendAgain]) => ({ rating, attendAgain }));
const attended = (pairs) => ({ title: 'X', status: 'completed', feedback: fb(pairs) });
const rejected = (reason) => ({ title: 'X', status: 'rejected_by_cmo', cmoDecision: { reason }, feedback: [] });

test('no history gives no_data', () => {
  assert.equal(scoreSeries([]).verdict, 'no_data');
  assert.equal(scoreSeries([{ title: 'X', status: 'pending_cmo' }]).verdict, 'no_data');
});

test('attended twice, rejected once for scheduling: attend, rejection not counted', () => {
  const r = scoreSeries([attended([[4, true], [5, true]]), attended([[4, true], [4, true]]), rejected('scheduling_conflict')]);
  assert.equal(r.verdict, 'attend');
  assert.equal(r.score, 0.73);
  assert.equal(r.rejections.aboutEvent, 0);
  assert.equal(r.rejections.scheduleOrBudget, 1);
});

test('same history but the rejection was low_value: score drops by 0.05', () => {
  const r = scoreSeries([attended([[4, true], [5, true]]), attended([[4, true], [4, true]]), rejected('low_value')]);
  assert.equal(r.score, 0.68);
  assert.equal(r.verdict, 'attend');
});

test('poor feedback gives skip', () => {
  const r = scoreSeries([attended([[2, false], [3, false]])]);
  assert.equal(r.verdict, 'skip');
  assert.equal(r.score, 0.38);
});

test('a single 5-star review is not enough for attend', () => {
  const r = scoreSeries([attended([[5, true]])]);
  assert.equal(r.verdict, 'consider');
  assert.equal(r.confidence, 'low');
});

test('two rejections about the event and no attendance gives skip', () => {
  const r = scoreSeries([rejected('not_relevant'), rejected('low_value')]);
  assert.equal(r.verdict, 'skip');
});

test('one rejection about the event and no attendance stays consider', () => {
  assert.equal(scoreSeries([rejected('not_relevant')]).verdict, 'consider');
});

test('approved but no feedback yet stays neutral', () => {
  const r = scoreSeries([{ title: 'X', status: 'approved', feedback: [] }]);
  assert.equal(r.score, 0.5);
  assert.equal(r.verdict, 'consider');
});

import { plainSummary } from '../src/services/scoring.js';

test('plain summary mentions ratings, attend-again share, decline reason and recommendation, not scores', () => {
  const r = scoreSeries([attended([[4, true], [5, true]]), attended([[4, true], [4, true]]), rejected('scheduling_conflict')]);
  const text = plainSummary(r);
  assert.match(text, /rated it 4\.25\/5/);
  assert.match(text, /100% said we should attend again/);
  assert.match(text, /scheduling clash/);
  assert.match(text, /Recommendation: attend\./);
  assert.doesNotMatch(text, /score|smooth|normal/i);
});
