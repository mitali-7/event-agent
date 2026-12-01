import mongoose from 'mongoose';

export const EVENT_STATUS = [
  'pending_cmo',
  'rejected_by_cmo',
  'pending_ceo',
  'rejected_by_ceo',
  'approved',
  'completed',
];

export const REJECTION_REASONS = ['not_relevant', 'low_value', 'scheduling_conflict', 'budget', 'other'];

const decisionSchema = new mongoose.Schema(
  {
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    decision: { type: String, enum: ['approved', 'rejected'] },
    comment: String,
    reason: { type: String, enum: REJECTION_REASONS },
    at: Date,
  },
  { _id: false }
);

// Same event series across years should share a key, e.g.
// "SaaS Summit 2026" and "SaaS Summit 2027" by the same organizer.
export function makeSeriesKey(organizer = '', title = '') {
  return `${organizer} ${title}`
    .toLowerCase()
    .replace(/\b(19|20)\d{2}\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const eventSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    organizer: { type: String, required: true, trim: true },
    eventUrl: { type: String, trim: true },
    date: { type: Date, required: true },
    startTime: String,
    endTime: String,
    venue: String,
    agenda: String,
    justification: { type: String, required: true },
    sourceEmail: String, // raw pasted email, kept for audit
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    attendees: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    status: { type: String, enum: EVENT_STATUS, default: 'pending_cmo', index: true },
    cmoDecision: decisionSchema,
    ceoDecision: decisionSchema,
    seriesKey: { type: String, index: true },
    feedbackRequestedAt: Date,
  },
  { timestamps: true }
);

eventSchema.pre('validate', function () {
  this.seriesKey = makeSeriesKey(this.organizer, this.title);
});

export default mongoose.model('Event', eventSchema);
