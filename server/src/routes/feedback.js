import { Router } from 'express';
import Event from '../models/Event.js';
import Feedback from '../models/Feedback.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(requireAuth);

// Events I attended where feedback was requested but I have not answered yet
router.get(
  '/pending',
  asyncHandler(async (req, res) => {
    const events = await Event.find({
      attendees: req.user._id,
      status: { $in: ['approved', 'completed'] },
      feedbackRequestedAt: { $ne: null },
    }).select('title organizer date venue');

    const done = await Feedback.find({ attendee: req.user._id, event: { $in: events.map((e) => e._id) } }).select('event');
    const doneIds = new Set(done.map((f) => String(f.event)));
    res.json({ events: events.filter((e) => !doneIds.has(String(e._id))) });
  })
);

// CMO / CEO: all feedback across events
router.get(
  '/',
  requireRole('cmo', 'ceo'),
  asyncHandler(async (_req, res) => {
    const feedback = await Feedback.find()
      .populate('event', 'title organizer date')
      .populate('attendee', 'name email')
      .sort('-createdAt');
    res.json({ feedback });
  })
);

export default router;
