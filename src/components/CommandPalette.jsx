import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CornerDownLeft, LayoutDashboard, Search, UserRound, Zap } from 'lucide-react';
import '../styles/command-palette.css';

const matches = (text, query) => {
  const haystack = text.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every(word => haystack.includes(word));
};

/**
 * Ctrl+K / Cmd+K launcher: jump to any page you can open, any student in your scope, or run a quick action.
 * Everything listed has already passed the role's access checks.
 */
export default function CommandPalette({ open, onClose, hubs, students, actions, onPage, onStudent }) {
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const input = useRef(null);
  const list = useRef(null);

  useEffect(() => { if (open) { setQuery(''); setCursor(0); window.setTimeout(() => input.current?.focus(), 0); } }, [open]);

  const results = useMemo(() => {
    const pages = hubs.flatMap(hub => hub.items.map(item => ({ kind: 'Pages', key: `page:${item.page}`, label: item.label, hint: hub.items.length > 1 ? hub.label : '', icon: hub.icon || LayoutDashboard, run: () => onPage(item.page) })));
    const people = students.map(s => ({ kind: 'Students', key: `student:${s.id}`, label: s.name, hint: `${s.id}${s.section ? ` · ${s.section}` : ''}`, initials: s.initials, icon: UserRound, run: () => onStudent(s) }));
    const quick = actions.map(a => ({ kind: 'Actions', key: `action:${a.label}`, label: a.label, hint: a.hint || '', icon: a.icon || Zap, run: a.run }));
    const q = query.trim();
    if (!q) return [...quick, ...pages.slice(0, 8)];
    return [
      ...quick.filter(item => matches(`${item.label} ${item.hint}`, q)),
      ...pages.filter(item => matches(`${item.label} ${item.hint}`, q)),
      ...people.filter(item => matches(`${item.label} ${item.hint}`, q)).slice(0, 8),
    ];
  }, [hubs, students, actions, query, onPage, onStudent]);

  useEffect(() => { setCursor(0); }, [query]);
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [cursor]);

  if (!open) return null;
  const choose = item => { if (!item) return; onClose(); item.run(); };
  const onKeyDown = event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setCursor(c => Math.min(c + 1, results.length - 1)); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setCursor(c => Math.max(c - 1, 0)); }
    else if (event.key === 'Enter') { event.preventDefault(); choose(results[cursor]); }
    else if (event.key === 'Escape') { event.preventDefault(); onClose(); }
  };

  let lastKind = '';
  return <div className="palette-scrim" onMouseDown={onClose}>
    <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette" onMouseDown={event => event.stopPropagation()}>
      <label className="palette-search">
        <Search size={18} />
        <input ref={input} value={query} onChange={event => setQuery(event.target.value)} onKeyDown={onKeyDown} placeholder="Jump to a page, find a student, or run an action…" role="combobox" aria-expanded="true" aria-controls="palette-results" aria-activedescendant={results[cursor] ? `palette-${cursor}` : undefined} />
        <kbd>Esc</kbd>
      </label>
      <div className="palette-results" id="palette-results" role="listbox" ref={list}>
        {results.map((item, index) => {
          const heading = item.kind !== lastKind ? <div className="palette-group" key={`group:${item.kind}`}>{item.kind}</div> : null;
          lastKind = item.kind;
          const Icon = item.icon;
          return [heading, <button type="button" key={item.key} id={`palette-${index}`} role="option" aria-selected={index === cursor} className="palette-item" onMouseMove={() => setCursor(index)} onClick={() => choose(item)}>
            <span className="palette-icon">{item.initials ? item.initials : <Icon size={16} />}</span>
            <span className="palette-label"><b>{item.label}</b>{item.hint && <small>{item.hint}</small>}</span>
            {index === cursor ? <CornerDownLeft size={14} /> : <ArrowRight size={14} />}
          </button>];
        })}
        {!results.length && <p className="palette-empty">Nothing matches “{query}”.</p>}
      </div>
      <div className="palette-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Ctrl</kbd><kbd>K</kbd> toggle</span></div>
    </div>
  </div>;
}
