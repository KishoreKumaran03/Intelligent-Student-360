import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BellRing, X } from 'lucide-react';
import { notificationService } from '../services/notificationService';
import '../styles/live.css';

const MAX_CARDS = 3;
const CARD_MS = 12000;

// Visible is enough (portals are often watched side by side, where only one window has focus).
const inFront = () => document.visibilityState === 'visible';

export const desktopNotifications = {
  supported: () => typeof window !== 'undefined' && 'Notification' in window,
  permission: () => (typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'denied'),
  async enable() { if (!this.supported()) return 'denied'; return Notification.requestPermission(); },
};

/**
 * New notifications from other people, as they arrive (the same pattern as VMS Hub):
 * - this tab is in front: a pop-up card in the workspace's style, with a button to the linked page;
 * - this tab is in the background: a desktop notification (when the person turned them on), which
 *   brings this tab forward and opens the page when clicked.
 * New means "not seen in this tab before", found by comparing ids after each change.
 */
export default function LiveNotices({ role, rev, onOpen }) {
  const [cards, setCards] = useState([]);
  const seen = useRef(null);

  useEffect(() => {
    let unread = [];
    try { unread = notificationService.list(role).filter(n => !n.readAt && !n.dismissedAt); } catch { unread = []; }
    const previous = seen.current;
    seen.current = { role, ids: new Set(unread.map(n => n.id)) };
    if (!previous || previous.role !== role) return;
    const fresh = unread.filter(n => !previous.ids.has(n.id));
    if (!fresh.length) return;
    if (inFront()) {
      setCards(list => [...fresh.map(n => ({ ...n, shownAt: Date.now() })), ...list.filter(card => !fresh.some(n => n.id === card.id))].slice(0, MAX_CARDS));
    } else if (desktopNotifications.permission() === 'granted') {
      for (const n of fresh.slice(0, MAX_CARDS)) {
        try {
          const popup = new Notification(n.title, { body: n.message || '', tag: n.id });
          popup.onclick = () => { window.focus(); popup.close(); open(n); };
        } catch { /* some browsers only allow notifications from a service worker */ }
      }
    }
  }, [role, rev]);

  useEffect(() => {
    if (!cards.length) return undefined;
    const timer = window.setInterval(() => setCards(list => list.filter(card => Date.now() - card.shownAt < CARD_MS)), 1000);
    return () => window.clearInterval(timer);
  }, [cards.length]);

  const dismiss = id => setCards(list => list.filter(card => card.id !== id));
  function open(n) {
    try { notificationService.markRead(n.id, role); } catch { /* best effort */ }
    dismiss(n.id);
    if (n.target?.page) onOpen(n.target.page);
  }

  if (!cards.length) return null;
  return <div className="live-cards" role="region" aria-label="New notifications" aria-live="polite">
    {cards.map(card => <article key={card.id} className={`live-card ${card.priority === 'high' ? 'urgent' : ''}`}>
      <span className="live-card-icon"><BellRing size={16} /></span>
      <div className="live-card-body">
        <b>{card.title}</b>
        {card.message && <p>{card.message}</p>}
        <div className="live-card-actions">
          {card.target?.page && <button type="button" className="live-card-primary" onClick={() => open(card)}>Open {card.target.page} <ArrowRight size={13} /></button>}
          <button type="button" onClick={() => dismiss(card.id)}>Later</button>
        </div>
      </div>
      <button type="button" className="live-card-close" aria-label="Close" onClick={() => dismiss(card.id)}><X size={14} /></button>
    </article>)}
  </div>;
}
