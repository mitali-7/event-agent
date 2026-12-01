import { Router } from 'express';
import Contact from '../models/Contact.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

// Employees see contacts they added; CMO and CEO see all
router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const filter = req.user.role === 'employee' ? { addedBy: req.user._id } : {};
    const contacts = await Contact.find(filter)
      .populate('event', 'title date')
      .populate('addedBy', 'name')
      .sort('-createdAt');
    res.json({ contacts });
  })
);

export default router;
