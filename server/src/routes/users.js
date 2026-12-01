import { Router } from 'express';
import User from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

// CMO and CEO need the user list to pick attendees
router.get(
  '/',
  requireAuth,
  requireRole('cmo', 'ceo'),
  asyncHandler(async (_req, res) => {
    const users = await User.find().select('name email role phone').sort('name');
    res.json({ users });
  })
);

export default router;
