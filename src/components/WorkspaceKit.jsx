import { Inbox, LayoutGrid, List, Search, X } from 'lucide-react';
import '../styles/workspace-kit.css';

/**
 * Shared building blocks for record workspaces (queues, registers, directories):
 * summary tiles, a toolbar with search / segmented filter / sort / layout toggle,
 * and small presentational pieces used inside record cards.
 */

export function StatTiles({ items }) {
  return <div className="kit-stats">{items.map(item => {
    const Icon = item.icon;
    const Tag = item.onClick ? 'button' : 'div';
    return <Tag key={item.label} type={item.onClick ? 'button' : undefined} className={`kit-stat tone-${item.tone || 'blue'} ${item.active ? 'active' : ''}`} onClick={item.onClick} aria-pressed={item.onClick ? Boolean(item.active) : undefined}>
      {Icon && <span className="kit-stat-icon"><Icon size={19} /></span>}
      <span className="kit-stat-body"><small>{item.label}</small><b>{item.value}</b>{item.hint && <em>{item.hint}</em>}</span>
    </Tag>;
  })}</div>;
}

export function Segmented({ options, value, onChange, label }) {
  return <div className="kit-segmented" role="tablist" aria-label={label}>{options.map(option => {
    const key = option.value ?? option.label;
    return <button key={key} type="button" role="tab" aria-selected={value === key} className={value === key ? 'selected' : ''} onClick={() => onChange(key)}>
      {option.label}{option.count != null && <i>{option.count}</i>}
    </button>;
  })}</div>;
}

export function SearchField({ value, onChange, placeholder = 'Search…' }) {
  return <label className="kit-search"><Search size={16} />
    <input value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} />
    {value && <button type="button" aria-label="Clear search" onClick={() => onChange('')}><X size={14} /></button>}
  </label>;
}

export function LayoutToggle({ value, onChange }) {
  return <div className="kit-layout-toggle" role="group" aria-label="Layout">
    <button type="button" className={value === 'grid' ? 'selected' : ''} aria-pressed={value === 'grid'} aria-label="Card grid" title="Card grid" onClick={() => onChange('grid')}><LayoutGrid size={16} /></button>
    <button type="button" className={value === 'list' ? 'selected' : ''} aria-pressed={value === 'list'} aria-label="Compact list" title="Compact list" onClick={() => onChange('list')}><List size={16} /></button>
  </div>;
}

export function Toolbar({ children }) {
  return <div className="kit-toolbar">{children}</div>;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Calendar-style tile for an ISO date (YYYY-MM-DD). Falls back to plain text for other formats. */
export function DateBadge({ date, tone = 'blue' }) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date || ''));
  if (!match) return <div className={`kit-date tone-${tone} plain`}><b>{date || '—'}</b></div>;
  const [, year, month, day] = match;
  const weekday = WEEKDAYS[new Date(Number(year), Number(month) - 1, Number(day)).getDay()];
  return <div className={`kit-date tone-${tone}`} aria-label={`${weekday} ${day} ${MONTHS[Number(month) - 1]} ${year}`}>
    <small>{MONTHS[Number(month) - 1]}</small><b>{Number(day)}</b><em>{weekday}</em>
  </div>;
}

export function MetaChip({ icon: Icon, children, tone }) {
  return <span className={`kit-chip ${tone ? `tone-${tone}` : ''}`}>{Icon && <Icon size={13} />}{children}</span>;
}

export function StatusPill({ status }) {
  const key = String(status || '').toLowerCase();
  const tone = /approved|resolved|completed|confirmed|closed|verified|published/.test(key) ? 'green'
    : /reject|declin|cancel|overdue|urgent|escalat/.test(key) ? 'red'
      : /pending|await|review|draft|needs/.test(key) ? 'amber' : 'blue';
  return <span className={`kit-pill tone-${tone}`}><i />{status}</span>;
}

export function EmptyState({ icon: Icon = Inbox, title, children, action }) {
  return <div className="kit-empty"><span><Icon size={24} /></span><b>{title}</b>{children && <p>{children}</p>}{action}</div>;
}

export function initialsOf(text) {
  return String(text || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase();
}
