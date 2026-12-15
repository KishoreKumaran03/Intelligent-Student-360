/** Tabs for the pages grouped under one sidebar entry. Hidden when the group has a single page. */
export default function HubTabs({ hub, page, onPage, counts = {} }) {
  if (!hub || hub.items.length < 2) return null;
  return <nav className="hub-tabs" aria-label={`${hub.label} pages`}>
    {hub.items.map(item => <button key={item.page} type="button" className={item.page === page ? 'selected' : ''} aria-current={item.page === page ? 'page' : undefined} onClick={() => onPage(item.page)}>
      {item.label}{counts[item.page] ? <i>{counts[item.page]}</i> : null}
    </button>)}
  </nav>;
}
