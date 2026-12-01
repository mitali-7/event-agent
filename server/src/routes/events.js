import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import Event, { EVENT_STATUS, REJECTION_REASONS } from '../models/Event.js';
import User from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { notify } from '../services/notify.js';
import { env } from '../config/env.js';
import Feedback from '../models/Feedback.js';
import { sendFeedbackRequests } from '../services/scheduler.js';
import { getSuggestion } from '../services/suggestion.js';

const router = Router();
router.use(requireAuth);

// Emails go out in the background so the request does not wait on the mail server.
const notifyLater = (...args) => {
  notify(...args).catch((err) => console.error('Notify failed:', err.message));
};

router.param('id', (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) return res.status(404).json({ error: 'Event not found' });
  next();
});

// ---------- helpers ----------
const link = (event) => `${env.clientUrl}/events/${event._id}`;
const when = (event) => `${new Date(event.date).toDateString()}${event.venue ? ` at ${event.venue}` : ''}`;
const sameId = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);

const populate = (query) =>
  query
    .populate('submittedBy', 'name email')
    .populate('attendees', 'name email')
    .populate('cmoDecision.by', 'name')
    .populate('ceoDecision.by', 'name');

function canView(user, event) {
  if (user.role !== 'employee') return true;
  return sameId(event.submittedBy, user._id) || event.attendees.some((a) => sameId(a, user._id));
}

// Marks an approved event "completed" once every assigned attendee has given feedback.
async function syncCompleted(eventId) {
  const e = await Event.findById(eventId).select('status attendees');
  if (!e) return false;
  if (e.status === 'completed') return true;
  if (e.status !== 'approved' || e.attendees.length === 0) return false;
  const done = new Set((await Feedback.distinct('attendee', { event: eventId })).map(String));
  if (!e.attendees.every((x) => done.has(String(x)))) return false;
  await Event.updateOne({ _id: eventId, status: 'approved' }, { $set: { status: 'completed' } });
  return true;
}

async function transitionError(id, res, message) {
  const exists = await Event.exists({ _id: id });
  return exists
    ? res.status(409).json({ error: message })
    : res.status(404).json({ error: 'Event not found' });
}

// ---------- schemas ----------
const oid = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');

const createSchema = z.object({
  title: z.string().trim().min(1),
  organizer: z.string().trim().min(1),
  eventUrl: z.string().trim().url().optional().or(z.literal('')),
  date: z.coerce.date(),
  startTime: z.string().trim().optional(),
  endTime: z.string().trim().optional(),
  venue: z.string().trim().optional(),
  agenda: z.string().trim().optional(),
  justification: z.string().trim().min(1),
  sourceEmail: z.string().optional(),
});

const reason = z.enum(REJECTION_REASONS).optional();

const cmoSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    comment: z.string().trim().optional(),
    reason,
  })
  .refine((d) => d.decision === 'approved' || d.comment, {
    message: 'A comment is required when rejecting',
    path: ['comment'],
  })
  .refine((d) => d.decision === 'approved' || d.reason, {
    message: `Pick a rejection reason: ${REJECTION_REASONS.join(', ')}`,
    path: ['reason'],
  });

const feedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  attendAgain: z.boolean(),
  comments: z.string().trim().optional(),
});

const ceoSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    comment: z.string().trim().optional(),
    reason,
    attendees: z.array(oid).optional(),
  })
  .refine((d) => d.decision === 'rejected' || (d.attendees && d.attendees.length > 0), {
    message: 'Pick at least one attendee when approving',
    path: ['attendees'],
  })
  .refine((d) => d.decision === 'approved' || d.comment, {
    message: 'A comment is required when rejecting',
    path: ['comment'],
  })
  .refine((d) => d.decision === 'approved' || d.reason, {
    message: `Pick a rejection reason: ${REJECTION_REASONS.join(', ')}`,
    path: ['reason'],
  });

// ---------- routes ----------

// Employee submits an event -> status pending_cmo, CMO and submitter are notified
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid event data', details: parsed.error.flatten().fieldErrors });
    }
    const data = parsed.data;
    if (!data.eventUrl) delete data.eventUrl;

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    if (!env.allowPastEvents && data.date < startOfToday) {
      return res.status(400).json({ error: 'Invalid event data', details: { date: ['Event date cannot be in the past'] } });
    }

    const event = await Event.create({ ...data, submittedBy: req.user._id });

    const cmos = await User.find({ role: 'cmo' });
    notifyLater(cmos, {
      event,
      subject: `New event awaiting your review: ${event.title}`,
      text: `${req.user.name} submitted "${event.title}" by ${event.organizer} (${when(event)}).\n\nWhy attend: ${event.justification}\n\nReview it here: ${link(event)}`,
    });
    notifyLater(req.user, {
      event,
      subject: `Event submitted: ${event.title}`,
      text: `Your event "${event.title}" has been sent to the CMO for review.\n\nTrack it here: ${link(event)}`,
    });

    res.status(201).json({ event: await populate(Event.findById(event._id)) });
  })
);

// Employees see events they submitted or are attending; CMO and CEO see all
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const filter =
      req.user.role === 'employee'
        ? { $or: [{ submittedBy: req.user._id }, { attendees: req.user._id }] }
        : {};
    if (req.query.status && EVENT_STATUS.includes(req.query.status)) filter.status = req.query.status;

    // Re-check completion for events already collecting feedback
    const stale = await Event.find({ status: 'approved', feedbackRequestedAt: { $ne: null } }).select('_id');
    await Promise.all(stale.map((x) => syncCompleted(x._id)));

    const events = await Event.find(filter).sort({ date: -1 }).populate('submittedBy', 'name').lean();
    res.json({ events });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    await syncCompleted(req.params.id);
    const event = await populate(Event.findById(req.params.id));
    if (!event || !canView(req.user, event)) return res.status(404).json({ error: 'Event not found' });

    let feedbackProgress = null;
    if (event.feedbackRequestedAt) {
      const done = new Set((await Feedback.distinct('attendee', { event: event._id })).map(String));
      const waiting = event.attendees.filter((a) => !done.has(String(a._id)));
      feedbackProgress = {
        responded: event.attendees.length - waiting.length,
        total: event.attendees.length,
        waitingOn: req.user.role === 'employee' ? undefined : waiting.map((a) => a.name),
      };
    }
    res.json({ event, feedbackProgress });
  })
);

// CMO decision: only valid while status is pending_cmo
router.post(
  '/:id/cmo-decision',
  requireRole('cmo'),
  asyncHandler(async (req, res) => {
    const parsed = cmoSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid decision', details: parsed.error.flatten().fieldErrors });
    }
    const { decision, comment, reason } = parsed.data;

    // Atomic: only one decision can win, even if two requests race
    const event = await populate(
      Event.findOneAndUpdate(
        { _id: req.params.id, status: 'pending_cmo' },
        {
          $set: {
            status: decision === 'approved' ? 'pending_ceo' : 'rejected_by_cmo',
            cmoDecision: { by: req.user._id, decision, comment, reason, at: new Date() },
          },
        },
        { new: true }
      )
    );
    if (!event) return transitionError(req.params.id, res, 'Event is not awaiting a CMO decision');

    if (decision === 'approved') {
      const ceos = await User.find({ role: 'ceo' });
      notifyLater(ceos, {
        event,
        subject: `CMO approved, needs your decision: ${event.title}`,
        text: `The CMO approved "${event.title}" (${when(event)}).${comment ? `\nCMO note: ${comment}` : ''}\n\nApprove or reject and choose attendees: ${link(event)}`,
      });
      notifyLater([event.submittedBy, req.user], {
        event,
        subject: `CMO approved: ${event.title}`,
        text: `"${event.title}" was approved by the CMO and now awaits the CEO.\n\n${link(event)}`,
      });
    } else {
      notifyLater([event.submittedBy, req.user], {
        event,
        subject: `CMO rejected: ${event.title}`,
        text: `"${event.title}" was rejected by the CMO.\nReason: ${comment}\n\n${link(event)}`,
      });
    }

    res.json({ event });
  })
);

// CEO decision: only valid while status is pending_ceo; approval needs attendees
router.post(
  '/:id/ceo-decision',
  requireRole('ceo'),
  asyncHandler(async (req, res) => {
    const parsed = ceoSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid decision', details: parsed.error.flatten().fieldErrors });
    }
    const { decision, comment, reason } = parsed.data;
    const attendeeIds = [...new Set(parsed.data.attendees || [])];

    if (decision === 'approved') {
      const found = await User.countDocuments({ _id: { $in: attendeeIds } });
      if (found !== attendeeIds.length) {
        return res.status(400).json({ error: 'One or more attendees do not exist' });
      }
    }

    const event = await populate(
      Event.findOneAndUpdate(
        { _id: req.params.id, status: 'pending_ceo' },
        {
          $set: {
            status: decision === 'approved' ? 'approved' : 'rejected_by_ceo',
            ceoDecision: { by: req.user._id, decision, comment, reason, at: new Date() },
            ...(decision === 'approved' ? { attendees: attendeeIds } : {}),
          },
        },
        { new: true }
      )
    );
    if (!event) return transitionError(req.params.id, res, 'Event is not awaiting a CEO decision');

    const cmos = await User.find({ role: 'cmo' });
    if (decision === 'approved') {
      notifyLater(event.attendees, {
        event,
        subject: `You are attending: ${event.title}`,
        text: `You have been approved to attend "${event.title}" by ${event.organizer} (${when(event)}).${comment ? `\nCEO note: ${comment}` : ''}\n\nAfter the event we will ask you for feedback.\n\n${link(event)}`,
      });
      notifyLater([event.submittedBy, ...cmos], {
        event,
        subject: `CEO approved: ${event.title}`,
        text: `"${event.title}" is approved. Attending: ${event.attendees.map((a) => a.name).join(', ')}.\n\n${link(event)}`,
      });
    } else {
      notifyLater([event.submittedBy, ...cmos], {
        event,
        subject: `CEO rejected: ${event.title}`,
        text: `"${event.title}" was rejected by the CEO.\nReason: ${comment}\n\n${link(event)}`,
      });
    }

    res.json({ event });
  })
);

// Demo/manual trigger: send the feedback request now instead of waiting for the daily job
router.post(
  '/:id/request-feedback',
  requireRole('cmo'),
  asyncHandler(async (req, res) => {
    const event = await sendFeedbackRequests(req.params.id);
    if (!event) {
      return transitionError(req.params.id, res, 'Event is not approved, or feedback was already requested');
    }
    res.json({ event: await populate(Event.findById(event._id)) });
  })
);

// Attendee submits feedback (only assigned attendees, once, after it was requested)
router.post(
  '/:id/feedback',
  asyncHandler(async (req, res) => {
    const parsed = feedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid feedback', details: parsed.error.flatten().fieldErrors });
    }

    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found' });
    if (!event.attendees.some((a) => sameId(a, req.user._id))) {
      return res.status(403).json({ error: 'Only assigned attendees can submit feedback' });
    }
    if (!event.feedbackRequestedAt) {
      return res.status(409).json({ error: 'Feedback has not been requested for this event yet' });
    }

    let feedback;
    try {
      feedback = await Feedback.create({ ...parsed.data, event: event._id, attendee: req.user._id });
    } catch (err) {
      if (err.code === 11000) return res.status(409).json({ error: 'You have already submitted feedback' });
      throw err;
    }

    // Status flips to "completed" once every assigned attendee has responded
    const completed = await syncCompleted(event._id);
    const responded = (await Feedback.distinct('attendee', { event: event._id })).length;
    res.status(201).json({ feedback, progress: { responded, total: event.attendees.length }, eventStatus: completed ? 'completed' : event.status });
  })
);

// CMO / CEO view feedback for one event
router.get(
  '/:id/feedback',
  requireRole('cmo', 'ceo'),
  asyncHandler(async (req, res) => {
    const feedback = await Feedback.find({ event: req.params.id }).populate('attendee', 'name email').sort('-createdAt');
    res.json({ feedback });
  })
);

// Suggestion for CMO / CEO, based on earlier editions of the same series
router.get(
  '/:id/suggestion',
  requireRole('cmo', 'ceo'),
  asyncHandler(async (req, res) => {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found' });
    res.json({ suggestion: await getSuggestion(event) });
  })
);

export default router;