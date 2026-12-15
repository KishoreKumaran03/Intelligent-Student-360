import { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { api } from '../services/apiClient';

function ago(iso, now) {
  const mins = Math.round((now - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' });
}

/**
 * Who did what, across every portal, newest first. The server writes one entry per accepted change
 * (backend/rules.js) and pushes new entries over the live event stream, so this list grows by itself.
 * Students see only entries about themselves.
 */
export default function ActivityFeed() {
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    api('/api/activity?limit=60').then(list => { if (alive) setEntries(list); }).catch(err => { if (alive) { setEntries([]); setError(err.offline ? 'Live activity needs the shared database.' : err.message); } });
    const onLive = event => { if (event.detail?.type === 'activity') setEntries(list => [event.detail.data, ...(list || []).filter(item => item.id !== event.detail.data.id)].slice(0, 100)); };
    window.addEventListener('student360:live', onLive);
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => { alive = false; window.removeEventListener('student360:live', onLive); window.clearInterval(timer); };
  }, []);

  if (entries === null) return <p className="drawer-note">Loading activity…</p>;
  if (error) return <p className="drawer-note">{error}</p>;
  if (!entries.length) return <p className="drawer-note">Nothing yet. Requests, bookings, approvals and minutes appear here the moment anyone acts on them.</p>;
  return <ol className="activity-feed">
    {entries.map(entry => <li key={entry.id} className="activity-entry">
      <span className={`presence-avatar role-${entry.role}`}>{entry.initials || entry.name?.slice(0, 2)}</span>
      <div>
        <p>{entry.text}</p>
        <small><Activity size={11} /> {entry.role} · {ago(entry.at, now)}</small>
      </div>
    </li>)}
  </ol>;
}
