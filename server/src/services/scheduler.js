import cron from 'node-cron';
import Event from '../models/Event.js';
import { notify } from './notify.js';
import { env } from '../config/env.js';

const DAY_MS = 24 * 60 * 60 * 1000;

// Claims one event atomically (so feedback mails never go out twice),
// then emails every attendee a feedback request.
export async function sendFeedbackRequests(eventId) {
  const event = await Event.findOneAndUpdate(
    { _id: eventId, status: 'approved', feedbackRequestedAt: null },
    { $set: { feedbackRequestedAt: new Date() } },
    { new: true }
  ).populate('attendees', 'name email');

  if (!event) return null;

  await notify(event.attendees, {
    event,
    subject: `Feedback requested: ${event.title}`,
    text: `Thanks for attending "${event.title}" by ${event.organizer}.\n\nPlease share quick feedback: a rating, and whether we should attend this event again.\n\n${env.clientUrl}/events/${event._id}/feedback`,
  });
  return event;
}

// Finds approved events whose date was at least a day ago and asks for feedback.
export async function runFeedbackJob() {
  const cutoff = new Date(Date.now() - DAY_MS);
  const due = await Event.find({
    status: 'approved',
    feedbackRequestedAt: null,
    date: { $lte: cutoff },
    'attendees.0': { $exists: true },
  }).select('_id');

  let sent = 0;
  for (const { _id } of due) {
    if (await sendFeedbackRequests(_id)) sent += 1;
  }
  console.log(`Feedback job: ${sent} event(s) processed`);
  return sent;
}

export function startScheduler() {
  const expr = process.env.FEEDBACK_CRON || '0 9 * * *'; // daily, 9:00 IST
  if (!cron.validate(expr)) throw new Error(`Invalid FEEDBACK_CRON: ${expr}`);

  cron.schedule(expr, () => runFeedbackJob().catch((e) => console.error('Feedback job failed:', e)), {
    timezone: 'Asia/Kolkata',
  });

  // Catch up on anything missed while the server was off
  runFeedbackJob().catch((e) => console.error('Feedback job failed:', e));
}
