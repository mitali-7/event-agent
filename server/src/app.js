import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import authRoutes from './routes/auth.js';
import eventRoutes from './routes/events.js';
import parseRoutes from './routes/parse.js';
import userRoutes from './routes/users.js';
import notificationRoutes from './routes/notifications.js';
import feedbackRoutes from './routes/feedback.js';
import whatsappRoutes from './routes/whatsapp.js';
import contactRoutes from './routes/contacts.js';

export const app = express();

app.use(cors({ origin: env.clientUrl }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

app.get('/health', (_req, res) => res.json({ ok: true }));
app.use('/auth', authRoutes);
app.use('/events/parse-email', parseRoutes);
app.use('/events', eventRoutes);
app.use('/users', userRoutes);
app.use('/notifications', notificationRoutes);
app.use('/feedback', feedbackRoutes);
app.use('/webhooks', whatsappRoutes);
app.use('/contacts', contactRoutes);

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});
