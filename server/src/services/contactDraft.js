// Pure helpers for turning a forwarded WhatsApp message into contact records.
import { z } from 'zod';
import { extractJson } from './emailDraft.js';

const MAX_CONTACTS = 10;

// "whatsapp:+91 98765-43210" -> "+919876543210"
export function normalizePhone(value = '') {
  const cleaned = String(value).replace(/^whatsapp:/i, '').replace(/[^\d+]/g, '');
  const plus = cleaned.startsWith('+') ? '+' : '';
  const digits = cleaned.replace(/\D/g, '');
  return digits ? `${plus}${digits}` : '';
}

const validPhone = (p) => /^\+?\d{7,15}$/.test(p);

const short = (max) => z.string().trim().min(1).max(max).nullable().catch(null);
const contactSchema = z.object({
  name: z.string().trim().min(1).max(100),
  company: short(100),
  phone: z.string().nullable().catch(null),
  email: z.string().trim().email().max(200).nullable().catch(null),
  notes: short(500),
});

// Validates each contact on its own: bad fields become null, nameless entries are dropped.
export function cleanContacts(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const item of list.slice(0, MAX_CONTACTS)) {
    const parsed = contactSchema.safeParse(item);
    if (!parsed.success) continue;
    const c = parsed.data;
    const phone = c.phone ? normalizePhone(c.phone) : '';
    out.push({
      name: c.name,
      company: c.company,
      phone: validPhone(phone) ? phone : null,
      email: c.email ? c.email.toLowerCase() : null,
      notes: c.notes,
    });
  }
  return out;
}

export function contactsFromModelOutput(raw) {
  const obj = extractJson(raw);
  if (!obj) return null; // model output unusable, caller falls back
  return cleanContacts(obj.contacts);
}

// Best-effort parser used when the LLM is unavailable: one contact per line.
// e.g. "Met Rahul Verma from Acme, rahul@acme.com, +91 98765 43210, partnership"
export function fallbackParse(text = '') {
  const contacts = [];
  for (const line of text.split(/\n|;/).map((l) => l.trim()).filter(Boolean)) {
    const email = line.match(/[^\s,;]+@[^\s,;]+\.[^\s,;]+/)?.[0] || null;
    const phone = line.match(/\+?\d[\d\s-]{6,}\d/)?.[0] || null;
    const rest = line
      .replace(email || '', ' ')
      .replace(phone || '', ' ')
      .replace(/^(met|spoke to|spoke with|talked to|chatted with)\s+/i, '')
      .replace(/\s+/g, ' ')
      .replace(/^[\s,-]+|[\s,-]+$/g, '');
    const [head, ...tail] = rest.split(/,| - /).map((s) => s.trim()).filter(Boolean);
    if (!head) continue;
    const m = head.match(/^(.*?)\s+(?:from|at|of)\s+(.+)$/i);
    contacts.push({
      name: m ? m[1] : head,
      company: m ? m[2] : null,
      phone,
      email,
      notes: tail.length ? tail.join(', ') : null,
    });
  }
  return cleanContacts(contacts);
}
