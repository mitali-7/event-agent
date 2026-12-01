import { useEffect, useState } from 'react';
import { api, hasToken, setToken } from './api.js';
import { Login, Events, NewEvent, EventDetail, Contacts, Inbox } from './pages.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!hasToken());
  const [view, setView] = useState({ name: 'events' });

  useEffect(() => {
    if (hasToken()) api('/auth/me').then((d) => setUser(d.user)).catch(() => setToken(null)).finally(() => setReady(true));
  }, []);

  if (!ready) return null;
  if (!user) return <Login onLogin={(u) => { setUser(u); setView({ name: 'events' }); }} />;

  const go = (name, id) => setView({ name, id });
  const nav = [['events', 'Events'], ...(user.role === 'employee' ? [['new', 'Submit event']] : []), ['contacts', 'Contacts'], ['inbox', 'Notifications']];

  return (
    <div className="shell">
      <aside>
        <div className="logo">◆ Event Agent</div>
        <nav>{nav.map(([k, label]) => <button key={k} className={view.name === k ? 'active' : ''} onClick={() => go(k)}>{label}</button>)}</nav>
        <div className="me">
          <strong>{user.name}</strong>
          <span className="muted">{user.role.toUpperCase()}</span>
          <button className="link" onClick={() => { setToken(null); setUser(null); }}>Sign out</button>
        </div>
      </aside>
      <main>
        {view.name === 'events' && <Events key={Date.now()} user={user} open={(id) => go('event', id)} />}
        {view.name === 'new' && <NewEvent open={(id) => go('event', id)} />}
        {view.name === 'event' && <EventDetail key={view.id} id={view.id} user={user} />}
        {view.name === 'contacts' && <Contacts />}
        {view.name === 'inbox' && <Inbox />}
      </main>
    </div>
  );
}
