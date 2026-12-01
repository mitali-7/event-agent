# Event Agent

A small agent for managing industry events at an organization. Employees submit events (optionally from an invitation email), the CMO and CEO approve or reject them, attendees give feedback afterwards, and the app uses that history to suggest whether to attend a future edition. Contacts met at events can be forwarded to a WhatsApp-style webhook and saved.

**Live demo:** _add link here_ (the free backend sleeps when idle, so the first load can take up to a minute)
**Code:** _add GitHub link here_

## Stack
MongoDB (Atlas), Express, React (Vite, plain CSS), Node. Groq LLM API for email parsing, contact extraction and suggestion wording. Nodemailer with Ethereal (fake inbox, every email has a preview link). node-cron for the feedback job.

## Demo logins
Password for all: `password123`

| Role | Email |
|---|---|
| CMO | cmo@demo.com |
| CEO | ceo@demo.com |
| Employee | aarav@demo.com, diya@demo.com, kabir@demo.com |

## Try this flow
1. Sign in as Aarav, open **Submit event**, paste an invitation email, click **Read email**, add a reason to attend, submit.
2. Sign in as the CMO and approve. Sign in as the CEO, approve and pick attendees.
3. As the CMO open the event and click **Send feedback request now** (normally a daily job does this the day after the event). Sign in as an attendee, open **Notifications** for the email preview, and submit feedback.
4. As the CMO open any later edition of the same event to see the suggestion.

## Run locally
Needs Node 18+ and a MongoDB Atlas connection string.

```
cd server
npm install
cp .env.example .env      # fill in MONGODB_URI, JWT_SECRET, GROQ_API_KEY, GROQ_MODEL
npm run seed              # creates the demo users
npm run dev               # http://localhost:5001

cd ../client
npm install
npm run dev               # http://localhost:5173
```
Run the tests with `npm test` inside `server`.

## How it is built
```
server/src
  models/       User, Event, Feedback, Contact, Notification
  routes/       auth, events, feedback, users, contacts, notifications, parse, whatsapp
  services/     mailer, notify, scheduler, scoring, suggestion, emailDraft, emailParser, contactDraft, contactExtractor, llm
  middleware/   JWT auth and role checks
client/src      React app (login, events, submit, event detail, contacts, notifications)
```
Event status flow: `pending_cmo` then `rejected_by_cmo` or `pending_ceo`, then `rejected_by_ceo` or `approved`, then `completed` once every attendee has given feedback. Decisions are atomic, so a stale click returns a conflict instead of overwriting.

## Suggestion engine
Rules decide, the LLM only explains. The score is the average feedback of earlier editions of the same event series (rating and "attend again", smoothed so one review cannot swing it), minus a small penalty for past rejections about the event itself. Rejections for scheduling or budget are not counted against the event. Thresholds and weights live in one config object (`server/src/services/scoring.js`) and are tunable, not validated against real data.

## Assumptions
- Three roles (Employee, CMO, CEO), seeded users, one CMO and one CEO. The CEO can also read feedback.
- A CMO rejection ends the flow. A CMO approval goes to the CEO, who approves or rejects and picks attendees.
- Rejections need a reason: not relevant, low value, scheduling conflict, budget or other.
- The event form stays lean; the CMO is assumed to research the host organization before deciding.
- Email details come from pasted text or an uploaded `.eml` (API). The employee reviews the prefilled form before submitting.
- Feedback is requested the day after the event date by a daily job (9:00 IST), which also runs on server start.
- Events dated in the past are blocked (set `ALLOW_PAST_EVENTS=true` for testing only).
- The same event series is matched on organizer plus title with the year removed.
- WhatsApp is a mock webhook shaped like Twilio's inbound fields. Senders are matched by registered phone number, and a contact links to the sender's latest started event.
- Emails go to Ethereal, so each one has a preview link instead of reaching a real inbox.

## With more time
- Gmail inbox integration (OAuth) so invitations arrive without pasting.
- Real WhatsApp through Twilio with signature validation, plus business-card photos read by a vision model.
- Always-on hosting and a proper job queue for scheduled mails.
- A trained classifier once there is enough labeled history, embeddings to match similar events across series, and recency weighting.
- Password reset or SSO, rate limiting, an audit log, route-level tests against an in-memory database, and CI.
- Fuzzy duplicate matching for contacts, `.eml` upload in the UI, and toast messages.
