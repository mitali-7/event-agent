import { Router } from 'express';
import User from '../models/User.js';
import Event from '../models/Event.js';
import Contact from '../models/Contact.js';
import { env } from '../config/env.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { normalizePhone } from '../services/contactDraft.js';
import { extractContacts } from '../services/contactExtractor.js';

const router = Router();
const DAY_MS = 24 * 60 * 60 * 1000;

// Mock of a WhatsApp provider webhook. The payload mirrors Twilio's inbound
// message fields (From, Body), so swapping in real WhatsApp later is mostly
// signature validation plus returning TwiML instead of JSON.
function verifySecret(req, res, next) {
  if (env.webhookSecret && req.headers['x-webhook-secret'] !== env.webhookSecret) {
    return res.status(401).json({ error: 'Invalid webhook secret' });
  }
  next();
}

router.post(
  '/whatsapp',
  verifySecret,
  asyncHandler(async (req, res) => {
    const from = normalizePhone(req.body?.From ?? req.body?.from ?? '');
    const body = String(req.body?.Body ?? req.body?.body ?? '').trim();
    if (!from || !body) return res.status(400).json({ error: 'Send From and Body' });

    // Only registered employees can add contacts; their phone identifies them
    const user = await User.findOne({ phone: from });
    if (!user) {
      return res.json({ reply: 'Sorry, this number is not registered with the Event Agent.', saved: [], duplicates: [] });
    }

    // Link to the latest event this person is attending that has started (or starts within a day)
    const event = await Event.findOne({
      attendees: user._id,
      status: { $in: ['approved', 'completed'] },
      date: { $lte: new Date(Date.now() + DAY_MS) },
    })
      .sort({ date: -1 })
      .select('title');

    const { contacts, source } = await extractContacts(body);
    if (contacts.length === 0) {
      return res.json({ reply: 'I could not find any names in that message. Try: "Met Rahul Verma from Acme, rahul@acme.com".', saved: [], duplicates: [], extractedBy: source });
    }

    const saved = [];
    const duplicates = [];
    for (const c of contacts) {
      const match = [c.email && { email: c.email }, c.phone && { phone: c.phone }].filter(Boolean);
      if (match.length && (await Contact.exists({ $or: match }))) {
        duplicates.push(c.name);
        continue;
      }
      saved.push(
        await Contact.create({ ...c, addedBy: user._id, event: event?._id, rawMessage: body.slice(0, 1000), source: 'whatsapp' })
      );
    }

    const parts = [];
    if (saved.length) parts.push(`Saved ${saved.length} contact${saved.length > 1 ? 's' : ''}: ${saved.map((c) => (c.company ? `${c.name} (${c.company})` : c.name)).join(', ')}.`);
    if (duplicates.length) parts.push(`Already in our database: ${duplicates.join(', ')}.`);
    if (saved.length) parts.push(event ? `Linked to ${event.title}.` : 'Not linked to an event.');

    res.json({ reply: parts.join(' '), saved, duplicates, linkedEvent: event?.title || null, extractedBy: source });
  })
);

export default router;
