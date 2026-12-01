import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid email or password format' });

    const user = await User.findOne({ email: parsed.data.email.toLowerCase() });
    if (!user || !(await user.checkPassword(parsed.data.password))) {
      return res.status(401).json({ error: 'Wrong email or password' });
    }

    const token = jwt.sign({ sub: user._id, role: user.role }, env.jwtSecret, { expiresIn: '8h' });
    res.json({ token, user: user.toSafe() });
  })
);

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user.toSafe() }));

export default router;
