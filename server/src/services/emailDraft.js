// Pure helpers for turning an email into an event draft. No network, no env.
import { simpleParser } from 'mailparser';
import { z } from 'zod';

export const DRAFT_FIELDS = ['title', 'organizer', 'eventUrl', 'date', 'startTime', 'endTime', 'venue', 'agenda'];

// Every field is validated on its own. Anything invalid becomes null instead of failing the whole draft.
const text = z.string().trim().min(1).max(2000).nullable().catch(null);
const draftSchema = z.object({
  title: text,
  organizer: text,
  eventUrl: z.string().trim().url().nullable().catch(null),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().catch(null),
  startTime: z.string().regex(/^\d{1,2}:\d{2}$/).nullable().catch(null),
  endTime: z.string().regex(/^\d{1,2}:\d{2}$/).nullable().catch(null),
  venue: text,
  agenda: text,
});

export function extractJson(raw = '') {
  const cleaned = raw.replace(/```(?:json)?/gi, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

export function normalizeDraft(raw) {
  const obj = extractJson(raw);
  const draft = draftSchema.parse(obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {});
  const missing = DRAFT_FIELDS.filter((f) => draft[f] === null);
  return { draft, missing, empty: missing.length === DRAFT_FIELDS.length };
}

const stripHtml = (html) =>
  html
    .replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Reads an uploaded .eml file into plain text (subject + sender + body)
export async function readEml(buffer) {
  const parsed = await simpleParser(buffer);
  const body = parsed.text || (parsed.html ? stripHtml(parsed.html) : '');
  return `Subject: ${parsed.subject || ''}\nFrom: ${parsed.from?.text || ''}\n\n${body}`.trim();
}
