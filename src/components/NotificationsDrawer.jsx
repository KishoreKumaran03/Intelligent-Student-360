import { useState } from 'react';
import ActivityFeed from './ActivityFeed';
import { desktopNotifications } from './LiveNotices';

/** The bell's drawer: your notifications, and the live activity feed of who did what. */
export default function NotificationsDrawer({ children, live }) {
  const [tab, setTab] = useState('notifications');
  const [permission, setPermission] = useState(() => desktopNotifications.permission());
  return <div className="notifications-drawer">
    <div className="drawer-tabs" role="tablist">
      <button type="button" role="tab" aria-selected={tab === 'notifications'} className={tab === 'notifications' ? 'selected' : ''} onClick={() => setTab('notifications')}>Notifications</button>
      <button type="button" role="tab" aria-selected={tab === 'activity'} className={tab === 'activity' ? 'selected' : ''} onClick={() => setTab('activity')}>Live activity</button>
    </div>
    {desktopNotifications.supported() && permission !== 'granted' && <div className="desktop-alerts">
      <span>{permission === 'denied' ? 'Desktop notifications are blocked for this site in the browser settings.' : 'Get a desktop notification when something arrives while this tab is in the background.'}</span>
      {permission !== 'denied' && <button type="button" className="button button-outline" onClick={async () => setPermission(await desktopNotifications.enable())}>Turn on</button>}
    </div>}
    {tab === 'notifications' ? children : live ? <ActivityFeed /> : <p className="drawer-note">Live activity needs the shared database. You are working offline in this browser.</p>}
  </div>;
}
