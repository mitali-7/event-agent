// Pure scoring logic for the suggestion engine. No database, no network,
// so every number can be unit-tested and explained.

export const CONFIG = {
  // How the two feedback questions are blended into one 0..1 score
  feedbackWeights: { rating: 0.5, attendAgain: 0.5 },
  // "Imaginary neutral responses" mixed in, so 1 or 2 reviews cannot swing the result
  priorStrength: 3,
  neutral: 0.5,
  // Taken off the score for each past rejection that was about the event itself
  meritRejectionPenalty: 0.05,
  // Rejection reasons that say nothing about the event's quality
  logisticsReasons: ['scheduling_conflict', 'budget'],
  thresholds: { attend: 0.65, skip: 0.4 },
  // Confidence depends on how many attendee responses back the score
  confidence: { medium: 3, high: 6 },
};

const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

export function scoreSeries(editions, cfg = CONFIG) {
  const history = [];
  const responses = [];
  let meritRejections = 0;
  let logisticsRejections = 0;

  for (const e of editions) {
    const fb = e.feedback || [];
    if (e.status === 'approved' || e.status === 'completed') {
      responses.push(...fb);
      history.push({
        title: e.title,
        date: e.date,
        outcome: fb.length ? 'attended' : 'approved',
        responses: fb.length,
        avgRating: fb.length ? round(fb.reduce((s, f) => s + f.rating, 0) / fb.length) : null,
      });
    } else if (e.status === 'rejected_by_cmo' || e.status === 'rejected_by_ceo') {
      const decision = e.status === 'rejected_by_cmo' ? e.cmoDecision : e.ceoDecision;
      const reason = decision?.reason || 'other';
      const logistics = cfg.logisticsReasons.includes(reason);
      if (logistics) logisticsRejections += 1;
      else meritRejections += 1;
      history.push({ title: e.title, date: e.date, outcome: 'rejected', reason, countedAgainstEvent: !logistics });
    }
    // pending editions carry no evidence yet, so they are skipped
  }

  if (history.length === 0) {
    return { verdict: 'no_data', score: null, confidence: 'none', history, reasons: ['No earlier editions of this event on record.'] };
  }

  // 1) Feedback score, 0..1
  const n = responses.length;
  const avgRating = n ? responses.reduce((s, f) => s + f.rating, 0) / n : null;
  const attendAgainShare = n ? responses.filter((f) => f.attendAgain).length / n : null;
  const w = cfg.feedbackWeights;
  const raw = n ? w.rating * ((avgRating - 1) / 4) + w.attendAgain * attendAgainShare : cfg.neutral;
  const smoothed = (n * raw + cfg.priorStrength * cfg.neutral) / (n + cfg.priorStrength);

  // 2) Rejection adjustment
  const adjustment = -cfg.meritRejectionPenalty * meritRejections;
  const finalScore = Math.min(1, Math.max(0, smoothed + adjustment));

  const s = round(finalScore, 4);
  const verdict = s >= cfg.thresholds.attend ? 'attend' : s <= cfg.thresholds.skip ? 'skip' : 'consider';
  const confidence = n >= cfg.confidence.high ? 'high' : n >= cfg.confidence.medium ? 'medium' : 'low';

  const reasons = [];
  reasons.push(
    n
      ? `${n} attendee response${n > 1 ? 's' : ''}: average rating ${round(avgRating)}/5, ${Math.round(attendAgainShare * 100)}% would attend again.`
      : 'No attendee feedback yet, so the feedback score stays neutral.'
  );
  if (meritRejections) reasons.push(`${meritRejections} past rejection${meritRejections > 1 ? 's' : ''} about the event itself (${round(adjustment)} on the score).`);
  if (logisticsRejections) reasons.push(`${logisticsRejections} past rejection${logisticsRejections > 1 ? 's' : ''} for scheduling or budget, not counted against the event.`);

  return {
    verdict,
    score: round(finalScore),
    confidence,
    feedback: { responses: n, avgRating: n ? round(avgRating) : null, attendAgainShare: n ? round(attendAgainShare) : null, raw: round(raw, 3), smoothed: round(smoothed, 3) },
    rejections: { aboutEvent: meritRejections, scheduleOrBudget: logisticsRejections, adjustment: round(adjustment) },
    history,
    reasons,
  };
}

const REASON_LABEL = {
  not_relevant: 'not relevant',
  low_value: 'low value',
  scheduling_conflict: 'a scheduling clash',
  budget: 'budget',
  other: 'other reasons',
};
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// Plain-language summary for the CMO/CEO: what attendees said, what was approved or
// declined before and why, then the recommendation. No scores or maths shown.
export function plainSummary(r) {
  if (r.verdict === 'no_data') {
    return 'There is no earlier record of this event, so there is nothing to base a recommendation on yet.';
  }
  const parts = [];
  const attended = r.history.filter((h) => h.outcome === 'attended').length;
  const f = r.feedback;
  if (f.responses) {
    parts.push(
      `We attended ${plural(attended, 'earlier edition')}. ${plural(f.responses, 'attendee')} rated it ${f.avgRating}/5 on average, and ${Math.round(f.attendAgainShare * 100)}% said we should attend again.`
    );
  } else {
    parts.push('No attendee feedback has come in on earlier editions yet.');
  }
  const declined = r.history.filter((h) => h.outcome === 'rejected');
  if (declined.length) {
    parts.push(
      `${plural(declined.length, 'earlier edition')} ${declined.length === 1 ? 'was' : 'were'} declined (${declined.map((h) => REASON_LABEL[h.reason] || 'other reasons').join(', ')}).`
    );
    if (r.rejections.scheduleOrBudget) parts.push('Declines for scheduling or budget are not held against the event.');
  }
  if (r.confidence === 'low') parts.push('This rests on limited feedback.');
  parts.push(
    { attend: 'Recommendation: attend.', consider: 'Recommendation: worth considering, the evidence is mixed or limited.', skip: 'Recommendation: skip.' }[r.verdict]
  );
  return parts.join(' ');
}
