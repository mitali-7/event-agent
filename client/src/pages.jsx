import { useEffect, useState } from 'react';
import { api, setToken } from './api.js';
import { Badge, Card, Field, Alert, fmt } from './ui.jsx';

const DEMO = [
  ['Employee (Aarav)', 'aarav@demo.com'],
  ['Employee (Diya)', 'diya@demo.com'],
  ['CMO', 'cmo@demo.com'],
  ['CEO', 'ceo@demo.com'],
];

export function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('password123');
  const [err, setErr] = useState('');
  const go = async (em) => {
    try {
      const d = await api('/auth/login', { method: 'POST', body: { email: em, password } });
      setToken(d.token);
      onLogin(d.user);
    } catch (e) {
      setErr(e.message);
    }
  };
  return (
    <div className="login">
      <form className="card login-card" onSubmit={(e) => { e.preventDefault(); go(email); }}>
        <div className="logo">◆ Event Agent</div>
        <p className="muted">Track, approve and learn from industry events.</p>
        <Field label="Email"><input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" /></Field>
        <Field label="Password"><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Alert>{err}</Alert>
        <button className="btn primary" type="submit">Sign in</button>
        <div className="demo">
          <span className="muted">Demo accounts</span>
          {DEMO.map(([label, em]) => (
            <button type="button" key={em} className="chip" onClick={() => go(em)}>{label}</button>
          ))}
        </div>
      </form>
    </div>
  );
}

export function Events({ user, open }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [onlyMine, setOnlyMine] = useState(false);
  useEffect(() => { api('/events').then((d) => setEvents(d.events)).finally(() => setLoading(false)); }, []);
  const needs = user.role === 'cmo' ? 'pending_cmo' : user.role === 'ceo' ? 'pending_ceo' : null;
  const list = onlyMine && needs ? events.filter((e) => e.status === needs) : events;
  return (
    <>
      <div className="page-head">
        <h2>Events</h2>
        {needs && (
          <button className={`chip ${onlyMine ? 'on' : ''}`} onClick={() => setOnlyMine(!onlyMine)}>
            Needs my decision ({events.filter((e) => e.status === needs).length})
          </button>
        )}
      </div>
      {loading ? <Card><p className="muted">Loading events…</p></Card> : list.length === 0 && <Card><p className="muted">Nothing here yet.</p></Card>}
      <div className="list">
        {list.map((e) => (
          <button key={e._id} className="row card" onClick={() => open(e._id)}>
            <div>
              <strong>{e.title}</strong>
              <div className="muted">{e.organizer} · {fmt(e.date)}{e.venue ? ` · ${e.venue}` : ''}</div>
            </div>
            <div className="right"><Badge status={e.status} /><span className="muted">by {e.submittedBy?.name}</span></div>
          </button>
        ))}
      </div>
    </>
  );
}

const EMPTY = { title: '', organizer: '', eventUrl: '', date: '', startTime: '', endTime: '', venue: '', agenda: '', justification: '' };

export function NewEvent({ open }) {
  const [f, setF] = useState(EMPTY);
  const [email, setEmail] = useState('');
  const [source, setSource] = useState('');
  const [msg, setMsg] = useState({ text: '', tone: 'red' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  const read = async () => {
    setBusy(true); setMsg({ text: '' });
    try {
      const d = await api('/events/parse-email', { method: 'POST', body: { text: email } });
      setF({ ...f, ...Object.fromEntries(Object.entries(d.draft).filter(([, v]) => v)) });
      setSource(d.sourceEmail);
      setMsg({ text: d.missing.length ? `Filled what I could. Please check: ${d.missing.join(', ')}.` : 'All fields filled. Please review.', tone: 'green' });
    } catch (e) { setMsg({ text: e.message, tone: 'red' }); }
    setBusy(false);
  };

  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const body = Object.fromEntries(Object.entries({ ...f, sourceEmail: source }).filter(([, v]) => v));
      const d = await api('/events', { method: 'POST', body });
      open(d.event._id);
    } catch (err) { setMsg({ text: err.message, tone: 'red' }); }
    setBusy(false);
  };

  return (
    <>
      <div className="page-head"><h2>Submit an event</h2></div>
      <Card title="Skip the typing" right={<span className="muted">optional</span>}>
        <textarea rows={4} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Paste the invitation email here and let AI fill the form" />
        <button className="btn" disabled={busy || !email.trim()} onClick={read}>✨ Read email</button>
      </Card>
      <form onSubmit={submit}>
        <Card title="Event details">
          <div className="grid">
            <Field label="Title *"><input required value={f.title} onChange={set('title')} /></Field>
            <Field label="Organizer *"><input required value={f.organizer} onChange={set('organizer')} /></Field>
            <Field label="Date *"><input required type="date" min={today} value={f.date} onChange={set('date')} /></Field>
            <Field label="Venue"><input value={f.venue} onChange={set('venue')} /></Field>
            <Field label="Start time"><input type="time" value={f.startTime} onChange={set('startTime')} /></Field>
            <Field label="End time"><input type="time" value={f.endTime} onChange={set('endTime')} /></Field>
          </div>
          <Field label="Event link"><input value={f.eventUrl} onChange={set('eventUrl')} placeholder="https://" /></Field>
          <Field label="Agenda"><textarea rows={2} value={f.agenda} onChange={set('agenda')} /></Field>
          <Field label="Why should we attend? *"><textarea required rows={3} value={f.justification} onChange={set('justification')} /></Field>
          <Alert tone={msg.tone}>{msg.text}</Alert>
          <button className="btn primary" disabled={busy}>{busy ? 'Sending…' : 'Send to CMO'}</button>
        </Card>
      </form>
    </>
  );
}

const VERDICT = { attend: ['Attend', 'green'], consider: ['Consider', 'amber'], skip: ['Skip', 'red'], no_data: ['Not enough data', 'grey'] };

function Suggestion({ id }) {
  const [s, setS] = useState(null);
  useEffect(() => { api(`/events/${id}/suggestion`).then((d) => setS(d.suggestion)).catch(() => {}); }, [id]);
  if (!s) return null;
  const [label, tone] = VERDICT[s.verdict];
  const n = s.feedback?.responses;
  return (
    <Card title="Suggestion" right={<Badge text={label} tone={tone} />}>
      <p>{s.narrative}</p>
      {n > 0 && <p className="muted">Based on {n} attendee response{n === 1 ? '' : 's'} from earlier editions</p>}
    </Card>
  );
}

function Decision({ event, kind, done }) {
  const [users, setUsers] = useState([]);
  const [pick, setPick] = useState([]);
  const [reason, setReason] = useState('low_value');
  const [comment, setComment] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { if (kind === 'ceo') api('/users').then((d) => setUsers(d.users)); }, [kind]);
  const send = async (decision) => {
    setErr('');
    try {
      await api(`/events/${event._id}/${kind}-decision`, {
        method: 'POST',
        body: { decision, comment: comment || undefined, reason: decision === 'rejected' ? reason : undefined, attendees: decision === 'approved' && kind === 'ceo' ? pick : undefined },
      });
      done();
    } catch (e) { setErr(e.message); }
  };
  const toggle = (id) => setPick(pick.includes(id) ? pick.filter((x) => x !== id) : [...pick, id]);
  return (
    <Card title="Your decision">
      {kind === 'ceo' && (
        <Field label="Who should attend?">
          <div className="chips">
            {users.map((u) => <button type="button" key={u._id} className={`chip ${pick.includes(u._id) ? 'on' : ''}`} onClick={() => toggle(u._id)}>{u.name}</button>)}
          </div>
        </Field>
      )}
      <Field label="Comment (required if rejecting)"><textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
      <Field label="If rejecting, reason">
        <select value={reason} onChange={(e) => setReason(e.target.value)}>
          <option value="not_relevant">Not relevant</option><option value="low_value">Low value</option>
          <option value="scheduling_conflict">Scheduling conflict</option><option value="budget">Budget</option><option value="other">Other</option>
        </select>
      </Field>
      <Alert>{err}</Alert>
      <div className="actions">
        <button className="btn primary" onClick={() => send('approved')}>Approve</button>
        <button className="btn danger" onClick={() => send('rejected')}>Reject</button>
      </div>
    </Card>
  );
}

function FeedbackForm({ id, done }) {
  const [rating, setRating] = useState(0);
  const [again, setAgain] = useState(null);
  const [comments, setComments] = useState('');
  const [err, setErr] = useState('');
  const send = async () => {
    try { await api(`/events/${id}/feedback`, { method: 'POST', body: { rating, attendAgain: again, comments: comments || undefined } }); done(); }
    catch (e) { setErr(e.message); }
  };
  return (
    <Card title="How was the event?">
      <Field label="Rating">
        <div className="chips">{[1, 2, 3, 4, 5].map((n) => <button key={n} className={`chip ${rating === n ? 'on' : ''}`} onClick={() => setRating(n)}>{n} ★</button>)}</div>
      </Field>
      <Field label="Should we attend this event again?">
        <div className="chips">
          <button className={`chip ${again === true ? 'on' : ''}`} onClick={() => setAgain(true)}>Yes</button>
          <button className={`chip ${again === false ? 'on' : ''}`} onClick={() => setAgain(false)}>No</button>
        </div>
      </Field>
      <Field label="Comments"><textarea rows={3} value={comments} onChange={(e) => setComments(e.target.value)} /></Field>
      <Alert>{err}</Alert>
      <button className="btn primary" disabled={!rating || again === null} onClick={send}>Submit feedback</button>
    </Card>
  );
}

export function EventDetail({ id, user }) {
  const [e, setE] = useState(null);
  const [fb, setFb] = useState([]);
  const [note, setNote] = useState('');
  const [prog, setProg] = useState(null);
  const load = () => {
    api(`/events/${id}`).then((d) => { setE(d.event); setProg(d.feedbackProgress); });
    if (user.role !== 'employee') api(`/events/${id}/feedback`).then((d) => setFb(d.feedback)).catch(() => {});
  };
  useEffect(load, [id]);
  if (!e) return <p className="muted">Loading…</p>;
  const isAttendee = e.attendees.some((a) => a._id === user.id);
  const leader = user.role !== 'employee';
  return (
    <>
      <div className="page-head"><h2>{e.title}</h2><Badge status={e.status} /></div>
      <Card>
        <p className="muted">{e.organizer} · {fmt(e.date)}{e.startTime ? ` · ${e.startTime}${e.endTime ? `–${e.endTime}` : ''}` : ''}{e.venue ? ` · ${e.venue}` : ''}</p>
        {e.eventUrl && <p><a href={e.eventUrl} target="_blank" rel="noreferrer">Event website ↗</a></p>}
        {e.agenda && <p><strong>Agenda</strong><br />{e.agenda}</p>}
        <p><strong>Why attend</strong><br />{e.justification}</p>
        {prog && <p className="muted">Feedback: {prog.responded} of {prog.total} received{prog.waitingOn?.length ? ` · waiting on ${prog.waitingOn.join(', ')}` : ''}</p>}
        <p className="muted">Submitted by {e.submittedBy?.name}{e.attendees.length ? ` · Attending: ${e.attendees.map((a) => a.name).join(', ')}` : ''}</p>
      </Card>
      {(e.cmoDecision || e.ceoDecision) && (
        <Card title="Approval trail">
          {[['CMO', e.cmoDecision], ['CEO', e.ceoDecision]].filter(([, d]) => d).map(([who, d]) => (
            <p key={who}><Badge text={`${who} ${d.decision}`} tone={d.decision === 'approved' ? 'green' : 'red'} /> {d.by?.name}{d.reason ? ` · ${d.reason.replace('_', ' ')}` : ''}{d.comment ? ` · “${d.comment}”` : ''}</p>
          ))}
        </Card>
      )}
      {leader && <Suggestion id={id} />}
      {user.role === 'cmo' && e.status === 'pending_cmo' && <Decision event={e} kind="cmo" done={load} />}
      {user.role === 'ceo' && e.status === 'pending_ceo' && <Decision event={e} kind="ceo" done={load} />}
      {user.role === 'cmo' && e.status === 'approved' && !e.feedbackRequestedAt && (
        <Card title="Demo helper"><button className="btn" onClick={async () => { await api(`/events/${id}/request-feedback`, { method: 'POST' }); load(); }}>Send feedback request now</button></Card>
      )}
      {isAttendee && e.feedbackRequestedAt && !note && <FeedbackForm id={id} done={() => { setNote('Thanks, your feedback was saved.'); load(); }} />}
      <Alert tone="green">{note}</Alert>
      {leader && fb.length > 0 && (
        <Card title={`Feedback (${fb.length})`}>
          {fb.map((x) => <p key={x._id}><strong>{x.attendee?.name}</strong> · {x.rating}★ · {x.attendAgain ? 'would attend again' : 'would not attend again'}{x.comments ? <><br /><span className="muted">{x.comments}</span></> : null}</p>)}
        </Card>
      )}
    </>
  );
}

export function Contacts() {
  const [list, setList] = useState([]);
  useEffect(() => { api('/contacts').then((d) => setList(d.contacts)); }, []);
  return (
    <>
      <div className="page-head"><h2>Contacts</h2></div>
      <Card>
        {list.length === 0 ? <p className="muted">No contacts yet. Forward names to the WhatsApp bot.</p> : (
          <table><thead><tr><th>Name</th><th>Company</th><th>Reach</th><th>Event</th><th>Notes</th></tr></thead>
            <tbody>{list.map((c) => <tr key={c._id}><td>{c.name}</td><td>{c.company || '–'}</td><td>{c.email || c.phone || '–'}</td><td>{c.event?.title || '–'}</td><td>{c.notes || '–'}</td></tr>)}</tbody></table>
        )}
      </Card>
    </>
  );
}

export function Inbox() {
  const [list, setList] = useState([]);
  useEffect(() => { api('/notifications').then((d) => setList(d.notifications)); }, []);
  return (
    <>
      <div className="page-head"><h2>Notifications</h2></div>
      {list.length === 0 && <Card><p className="muted">No notifications yet.</p></Card>}
      {list.map((n) => (
        <Card key={n._id} title={n.subject} right={<span className="muted">{fmt(n.createdAt)}</span>}>
          <p className="muted pre">{n.body}</p>
          {n.previewUrl && <a href={n.previewUrl} target="_blank" rel="noreferrer">Open email preview ↗</a>}
        </Card>
      ))}
    </>
  );
}
