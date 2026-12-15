import { useEffect, useState } from 'react';
import { api } from '../services/apiClient';

const BEAT_MS = 15000;

/**
 * Shows who else is signed in right now, in any portal, and which page they are on.
 * Each open portal sends a heartbeat with its current page; the API keeps people who beat in the last 45 seconds.
 */
export default function PresenceStack({ session, page }) {
  const [people, setPeople] = useState([]);
  const enabled = Boolean(session && !session.offline);

  useEffect(() => {
    if (!enabled) return undefined;
    let stopped = false;
    const beat = async () => {
      if (document.hidden) return;
      try { const list = await api('/api/presence', { method: 'POST', body: { page } }); if (!stopped && Array.isArray(list)) setPeople(list); }
      catch { if (!stopped) setPeople([]); }
    };
    beat();
    const timer = window.setInterval(beat, BEAT_MS);
    const onVisible = () => { if (!document.hidden) beat(); };
    // Someone joined, left or moved page: the live event stream says so at once.
    let pending = null;
    const onLive = event => { if (event.detail?.type === 'presence' && !pending) pending = window.setTimeout(() => { pending = null; beat(); }, 300); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('student360:live', onLive);
    return () => { stopped = true; window.clearInterval(timer); window.clearTimeout(pending); document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('student360:live', onLive); };
  }, [enabled, page]);

  useEffect(() => {
    if (!enabled) return undefined;
    const leave = () => { try { navigator.sendBeacon?.('/api/presence/leave', new Blob([JSON.stringify({ token: JSON.parse(localStorage.getItem('is360.session') || 'null')?.token || '' })], { type: 'application/json' })); } catch { /* best effort */ } };
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  }, [enabled]);

  if (!enabled || !people.length) return null;
  const others = people.filter(person => person.id !== session.id);
  const shown = people.slice(0, 4);
  return <div className="presence" tabIndex={0} aria-label={`${people.length} online now`}>
    <div className="presence-stack">
      {shown.map(person => <span key={person.id} className={`presence-avatar role-${person.role}`} title={`${person.name} · ${person.role}`}>{person.initials}</span>)}
    </div>
    <span className="presence-count">{others.length ? `${others.length} online` : 'Only you'}</span>
    <div className="presence-pop" role="tooltip">
      <h4>Online now</h4>
      {people.map(person => <div className="presence-row" key={person.id}>
        <span className={`presence-avatar role-${person.role}`}>{person.initials}</span>
        <span><b>{person.name}{person.id === session.id ? ' (you)' : ''}</b><small>{person.role} · {person.page || 'Workspace'}</small></span>
      </div>)}
    </div>
  </div>;
}
