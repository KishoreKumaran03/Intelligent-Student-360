import { useMemo, useState } from 'react';
import { AlertTriangle, Award, BadgeCheck, BookOpen, BriefcaseBusiness, Building2, CalendarDays, Check, CheckCircle2, Download, ExternalLink, Flag, Globe, Hourglass, Inbox, Layers, MessageSquare, Pencil, Send, ShieldCheck, Sparkles, Target, UserRound, Users, X } from 'lucide-react';
import { opportunities, students } from '../data/mock';
import { currentStudentId, authorizationService, demoActors } from '../services/authorizationService';
import { institutionalIntelligenceService as intelligence } from '../services/institutionalIntelligenceService';
import { exportAchievementReportCsv, exportAchievementReportPdf } from '../services/reportService';
import { DateBadge, EmptyState, LayoutToggle, MetaChip, SearchField, Segmented, StatTiles, StatusPill, Toolbar, initialsOf } from '../components/WorkspaceKit';
import '../styles/record-workspaces.css';

const feedback = (onAction, message) => onAction?.(message);
const attempt = (onAction, run) => { try { run(); } catch (error) { feedback(onAction, error instanceof Error ? error.message : 'Action failed'); } };

/* ------------------------------------------------------------------ Achievements */

const achievementGroups = [
  { label: 'Paper presentations', matches: ['paper presentation'] },
  { label: 'Hackathons', matches: ['hackathon'] },
  { label: 'Events', matches: ['event participation'] },
  { label: 'Projects', matches: ['project achievement'] },
  { label: 'Other achievements', matches: [] }
];
const achievementGroupFor = item => achievementGroups.find(group => group.matches.some(value => String(item.category).toLowerCase().includes(value)))?.label || 'Other achievements';

export function AchievementsWorkspace({ studentId, role, onAction }) {
  const [items] = useState(() => intelligence.achievements(studentId));
  const [category, setCategory] = useState('All');
  const [verification, setVerification] = useState('All');
  const [query, setQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [layout, setLayout] = useState('grid');
  const enriched = useMemo(() => items.map(item => ({ ...item, studentName: students.find(student => student.id === item.studentId)?.name || item.studentId, categoryGroup: achievementGroupFor(item) })), [items]);
  const needle = query.trim().toLowerCase();
  const visible = enriched.filter(item => (category === 'All' || item.categoryGroup === category)
    && (verification === 'All' || (verification === 'Verified' ? item.verified : !item.verified))
    && (!needle || `${item.title} ${item.organization} ${item.studentId} ${item.studentName}`.toLowerCase().includes(needle))
    && (!fromDate || item.date >= fromDate) && (!toDate || item.date <= toDate));
  const filters = { category, verification, search: query, from: fromDate, to: toDate };
  const filtered = category !== 'All' || verification !== 'All' || query || fromDate || toDate;
  const clear = () => { setCategory('All'); setVerification('All'); setQuery(''); setFromDate(''); setToDate(''); };
  const exportCsv = () => attempt(onAction, () => { exportAchievementReportCsv(visible, filters); feedback(onAction, `Downloaded CSV with ${visible.length} filtered achievement records.`); });
  const exportPdf = async () => { try { await exportAchievementReportPdf(visible, filters); feedback(onAction, `Downloaded PDF with ${visible.length} filtered achievement records.`); } catch (error) { feedback(onAction, error.message); } };
  const verified = enriched.filter(item => item.verified).length;

  return <div className="kit-workspace">
    <StatTiles items={[
      { label: 'Records', value: enriched.length, hint: role === 'Student' ? 'On your record' : 'In the department register', icon: Award, tone: 'blue', active: verification === 'All', onClick: () => setVerification('All') },
      { label: 'Verified', value: verified, hint: 'Evidence checked', icon: BadgeCheck, tone: 'green', active: verification === 'Verified', onClick: () => setVerification(verification === 'Verified' ? 'All' : 'Verified') },
      { label: 'Needs review', value: enriched.length - verified, hint: 'Evidence not yet verified', icon: Hourglass, tone: 'amber', active: verification === 'Needs review', onClick: () => setVerification(verification === 'Needs review' ? 'All' : 'Needs review') },
      { label: 'Students recognised', value: new Set(enriched.map(item => item.studentId)).size, hint: 'With at least one record', icon: Users, tone: 'violet' }
    ]} />
    <Toolbar>
      <SearchField value={query} onChange={setQuery} placeholder="Search title, student or organisation" />
      <Segmented label="Category" value={category} onChange={setCategory} options={[{ label: 'All', count: enriched.length }, ...achievementGroups.map(group => ({ label: group.label, count: enriched.filter(item => item.categoryGroup === group.label).length })).filter(option => option.count)]} />
      <span className="kit-spacer" />
      <label className="rw-date">From<input type="date" value={fromDate} onChange={event => setFromDate(event.target.value)} /></label>
      <label className="rw-date">To<input type="date" value={toDate} onChange={event => setToDate(event.target.value)} /></label>
      <LayoutToggle value={layout} onChange={setLayout} />
      <button type="button" className="button button-outline" onClick={exportCsv} disabled={!visible.length}><Download size={15} />CSV</button>
      <button type="button" className="button button-primary" onClick={exportPdf} disabled={!visible.length}><Download size={15} />PDF</button>
    </Toolbar>
    <div className="kit-count">{visible.length} of {enriched.length} records shown. Downloads contain only the records shown.</div>
    {visible.length ? <div className={`kit-cards ${layout}`}>{visible.map(item => <article className={`kit-card tone-${item.verified ? 'green' : 'amber'}`} key={item.id}>
      <div className="kit-card-head">
        <DateBadge date={item.date} tone={item.verified ? 'green' : 'amber'} />
        <div className="kit-card-title"><small>{item.categoryGroup}</small><h3>{item.title}</h3><p>{item.description}</p></div>
        <StatusPill status={item.verified ? 'Verified' : 'Needs review'} />
      </div>
      <div className="kit-card-foot">
        <span className="kit-person"><span className="kit-avatar">{initialsOf(item.studentName)}</span><span><b>{item.studentName}</b><small>{item.studentId}</small></span></span>
        <span className="kit-spacer" />
        <MetaChip icon={Building2}>{item.organization}</MetaChip>
      </div>
    </article>)}</div> : <EmptyState icon={Award} title={enriched.length ? 'No records match these filters' : 'No achievement records yet'} action={filtered ? <button type="button" className="button button-outline small" onClick={clear}>Clear filters</button> : null}>{enriched.length ? 'Try another category, date range or search term.' : 'Records appear here once faculty or the office add them.'}</EmptyState>}
    <div className="data-note"><ShieldCheck size={14} /> Faculty, Tutor, Office and HOD users maintain these records. Students do not upload or alter institutional achievement data.</div>
  </div>;
}

/* ------------------------------------------------------------------ External intelligence */

export function ExternalIntelligenceWorkspace({ role, onAction }) {
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [show, setShow] = useState('All');
  const [layout, setLayout] = useState('grid');
  const [items, setItems] = useState(() => intelligence.resources());
  const review = item => attempt(onAction, () => { setItems(items.map(resource => resource.id === item.id ? intelligence.updateResource(item.id, { reviewed: true }, role) : resource)); feedback(onAction, `${item.title} marked as reviewed.`); });
  const categories = [...new Set(items.map(item => item.category))];
  const reviewed = items.filter(item => item.reviewed).length;
  const needle = query.trim().toLowerCase();
  const visible = items.filter(item => (category === 'All' || item.category === category) && (show === 'All' || (show === 'Reviewed' ? item.reviewed : !item.reviewed)) && (!needle || `${item.title} ${item.summary} ${item.publisher} ${item.relevance}`.toLowerCase().includes(needle)));

  return <div className="kit-workspace">
    <StatTiles items={[
      { label: 'Curated resources', value: items.length, hint: `${categories.length} categories`, icon: Globe, tone: 'blue', active: show === 'All', onClick: () => setShow('All') },
      { label: 'To review', value: items.length - reviewed, hint: 'Not yet marked reviewed', icon: Hourglass, tone: 'amber', active: show === 'To review', onClick: () => setShow(show === 'To review' ? 'All' : 'To review') },
      { label: 'Reviewed', value: reviewed, hint: 'Read by the department', icon: CheckCircle2, tone: 'green', active: show === 'Reviewed', onClick: () => setShow(show === 'Reviewed' ? 'All' : 'Reviewed') }
    ]} />
    <Toolbar>
      <SearchField value={query} onChange={setQuery} placeholder="Search title, publisher or relevance" />
      <Segmented label="Category" value={category} onChange={setCategory} options={[{ label: 'All', count: items.length }, ...categories.map(label => ({ label, count: items.filter(item => item.category === label).length }))]} />
      <span className="kit-spacer" />
      <LayoutToggle value={layout} onChange={setLayout} />
    </Toolbar>
    {visible.length ? <div className={`kit-cards ${layout}`}>{visible.map(item => <article className={`kit-card ${item.reviewed ? 'tone-green' : ''}`} key={item.id}>
      <div className="kit-card-head">
        <span className="rw-icon"><Sparkles size={19} /></span>
        <div className="kit-card-title"><small>{item.category}</small><h3>{item.title}</h3><p>{item.summary}</p></div>
        {item.reviewed && <StatusPill status="Reviewed" />}
      </div>
      <div className="kit-chips"><MetaChip icon={Building2}>{item.publisher}</MetaChip><MetaChip icon={CalendarDays}>{item.date}</MetaChip><MetaChip>{item.sample ? 'Sample curated resource' : 'Source reference'}</MetaChip></div>
      <dl className="rw-facts kit-list-hide"><div><dt><Target size={13} />Department relevance</dt><dd>{item.relevance}</dd></div><div><dt><Flag size={13} />Suggested follow-up</dt><dd>{item.followUp}</dd></div></dl>
      <div className="kit-card-foot"><span className="kit-spacer" />
        <a className="button button-outline small" href={item.url} target="_blank" rel="noreferrer"><ExternalLink size={15} />Open source</a>
        <button type="button" className={`button small ${item.reviewed ? 'button-quiet' : 'button-primary'}`} disabled={item.reviewed} onClick={() => review(item)}><Check size={15} />{item.reviewed ? 'Reviewed' : 'Mark reviewed'}</button>
      </div>
    </article>)}</div> : <EmptyState icon={Globe} title="No resources match these filters">Try another category or search term.</EmptyState>}
    <div className="data-note"><ShieldCheck size={14} /> Static, source-attributed resources for this demo. This page does not retrieve current news automatically.</div>
  </div>;
}

/* ------------------------------------------------------------------ Placement matches */

const PAGE = 24;

export function PlacementMatchesWorkspace({ role, onAction, initialOpportunity = 'All' }) {
  const [opportunity, setOpportunity] = useState(initialOpportunity);
  const [section, setSection] = useState('All classes');
  const [minimumFit, setMinimumFit] = useState('Any fit');
  const [query, setQuery] = useState('');
  const [layout, setLayout] = useState('grid');
  const [limit, setLimit] = useState(PAGE);
  const [sent, setSent] = useState({});
  const rows = useMemo(() => opportunities.flatMap(item => students.map(student => {
    const matched = item.skills.filter(skill => (student.skills || []).some(existing => existing.toLowerCase() === skill.toLowerCase()));
    return { id: `${item.name}-${student.id}`, opportunity: item.name, company: item.company, student, matched, missing: item.skills.filter(skill => !matched.includes(skill)), fit: Math.round((matched.length / (item.skills.length || 1)) * 100), deadline: item.deadline };
  })).sort((a, b) => b.fit - a.fit || a.student.name.localeCompare(b.student.name)), []);
  const floor = minimumFit === 'Any fit' ? 0 : Number.parseInt(minimumFit, 10);
  const needle = query.trim().toLowerCase();
  const visible = rows.filter(row => (opportunity === 'All' || row.opportunity === opportunity) && (section === 'All classes' || row.student.section === section) && row.fit >= floor && (!needle || `${row.student.name} ${row.student.id} ${row.opportunity} ${row.company}`.toLowerCase().includes(needle)));
  const send = row => attempt(onAction, () => { intelligence.shareOpportunity({ name: row.opportunity }, [row.student.id], `Recommended for review based on a ${row.fit}% skills fit.`, role, demoActors[role]?.actorId); setSent({ ...sent, [row.id]: true }); feedback(onAction, `${row.opportunity} sent to ${row.student.name}.`); });
  const strong = visible.filter(row => row.fit >= 75).length;
  const average = visible.length ? Math.round(visible.reduce((sum, row) => sum + row.fit, 0) / visible.length) : null;

  return <div className="kit-workspace">
    <StatTiles items={[
      { label: 'Matches in view', value: visible.length, hint: `${opportunities.length} opportunities × ${students.length} students`, icon: Layers, tone: 'blue' },
      { label: 'Strong fit', value: strong, hint: '75% or more of the listed skills', icon: BadgeCheck, tone: 'green', active: minimumFit === '75%+', onClick: () => setMinimumFit(minimumFit === '75%+' ? 'Any fit' : '75%+') },
      { label: 'Average fit', value: average == null ? '—' : `${average}%`, hint: 'Across the matches in view', icon: Target, tone: 'violet' }
    ]} />
    <Toolbar>
      <SearchField value={query} onChange={value => { setQuery(value); setLimit(PAGE); }} placeholder="Search student, opportunity or company" />
      <Segmented label="Minimum fit" value={minimumFit} onChange={value => { setMinimumFit(value); setLimit(PAGE); }} options={[{ label: 'Any fit' }, { label: '50%+' }, { label: '75%+' }]} />
      <span className="kit-spacer" />
      <select aria-label="Opportunity" value={opportunity} onChange={event => { setOpportunity(event.target.value); setLimit(PAGE); }}><option value="All">All opportunities</option>{opportunities.map(item => <option key={item.name}>{item.name}</option>)}</select>
      <select aria-label="Class" value={section} onChange={event => { setSection(event.target.value); setLimit(PAGE); }}><option>All classes</option>{[...new Set(students.map(student => student.section))].map(value => <option key={value}>{value}</option>)}</select>
      <LayoutToggle value={layout} onChange={setLayout} />
    </Toolbar>
    {visible.length ? <>
      <div className={`kit-cards ${layout}`}>{visible.slice(0, limit).map(row => <article className={`kit-card tone-${row.fit >= 75 ? 'green' : row.fit >= 50 ? 'amber' : 'red'}`} key={row.id}>
        <div className="kit-card-head">
          <span className="kit-avatar rw-avatar">{initialsOf(row.student.name)}</span>
          <div className="kit-card-title"><small>{row.student.id} · {row.student.section} · CGPA {row.student.cgpa}</small><h3>{row.student.name}</h3><p>{row.opportunity} · {row.company} · apply by {row.deadline}</p></div>
          <div className={`rw-fit ${row.fit >= 75 ? 'strong' : row.fit >= 50 ? 'fair' : 'weak'}`} role="img" aria-label={`${row.fit} percent fit`}><b>{row.fit}%</b><small>fit</small><i><u style={{ width: `${row.fit}%` }} /></i></div>
        </div>
        <div className="kit-chips">
          {row.matched.map(skill => <MetaChip key={skill} icon={Check} tone="blue">{skill}</MetaChip>)}
          {row.missing.map(skill => <MetaChip key={skill} icon={AlertTriangle} tone="amber">Gap: {skill}</MetaChip>)}
        </div>
        <div className="kit-card-foot"><span className="kit-spacer" />
          <button type="button" className="button button-quiet small" onClick={() => onAction(`${row.student.name} · ${row.opportunity} opened for authorized review`)}><ExternalLink size={15} />Review evidence</button>
          <button type="button" className="button button-primary small" disabled={sent[row.id]} onClick={() => send(row)}><Send size={15} />{sent[row.id] ? 'Sent' : 'Send to student'}</button>
        </div>
      </article>)}</div>
      {visible.length > limit && <button type="button" className="button button-outline rw-more" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, visible.length - limit)} more of {visible.length - limit} remaining</button>}
    </> : <EmptyState icon={BriefcaseBusiness} title={rows.length ? 'No matches meet these filters' : 'Nothing to match yet'}>{rows.length ? 'Lower the minimum fit or clear the search.' : 'Add students and publish an opportunity in Placement to see matches.'}</EmptyState>}
    <div className="data-note"><ShieldCheck size={14} /> Matching is deterministic, based on recorded skills, and is for human review. No application or selection is made automatically.</div>
  </div>;
}

/* ------------------------------------------------------------------ Messages */

export function MessagesWorkspace({ role, onAction }) {
  const actorId = demoActors[role]?.actorId;
  const [items, setItems] = useState(() => intelligence.messages(role, actorId));
  const [quickMessages, setQuickMessages] = useState(() => intelligence.quickMessages());
  const recipients = role === 'Student'
    ? [{ role: 'Tutor', id: 'tutor:meera-nair', name: 'Dr. Meera Nair' }, ...(authorizationService.canStudentContactHOD(actorId) ? [{ role: 'HOD', id: 'hod:priya-nair', name: 'Dr. Priya Nair' }] : [])]
    : role === 'HOD' ? [{ role: 'Tutor', id: 'tutor:meera-nair', name: 'Dr. Meera Nair' }, { role: 'Faculty', id: 'faculty:karthik-s', name: 'Prof. Karthik S' }]
      : [{ role: 'Student', id: '22CS018', name: 'Ananya Rao' }, { role: 'HOD', id: 'hod:priya-nair', name: 'Dr. Priya Nair' }];
  const [recipientId, setRecipientId] = useState(recipients[0].id);
  const recipient = recipients.find(item => item.id === recipientId) || recipients[0];
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [query, setQuery] = useState('');
  const [box, setBox] = useState('All');
  const deliver = (label, text, done) => attempt(onAction, () => { const item = intelligence.sendMessage({ toRole: recipient.role, toId: recipient.id, subject: label, body: text }, role, actorId); setItems([item, ...items]); feedback(onAction, `Message sent to ${recipient.name}.`); done?.(); });
  const saveEdit = message => attempt(onAction, () => { const updated = intelligence.updateQuickMessage(message.id, draft); setQuickMessages(quickMessages.map(item => item.id === updated.id ? updated : item)); setEditing(null); feedback(onAction, `${message.label} updated.`); });
  const isSent = item => item.fromRole === role;
  const needle = query.trim().toLowerCase();
  const visible = items.filter(item => (box === 'All' || (box === 'Sent' ? isSent(item) : !isSent(item))) && (!needle || `${item.subject} ${item.body} ${item.fromId} ${item.toId}`.toLowerCase().includes(needle)));
  const sentCount = items.filter(isSent).length;

  return <div className="kit-workspace">
    <div className="rw-split">
      <section className="panel rw-compose">
        <div className="eyebrow">NEW MESSAGE</div>
        <h2>Send to</h2>
        <Segmented label="Recipient" value={recipientId} onChange={setRecipientId} options={recipients.map(item => ({ value: item.id, label: `${item.name} · ${item.role}` }))} />
        <input aria-label="Subject" placeholder="Subject" value={subject} onChange={event => setSubject(event.target.value)} />
        <textarea aria-label="Message" rows={4} placeholder={`Write a message to ${recipient.name}`} value={body} onChange={event => setBody(event.target.value)} />
        <button type="button" className="button button-primary" disabled={!subject.trim() || !body.trim()} onClick={() => deliver(subject.trim(), body.trim(), () => { setSubject(''); setBody(''); })}><Send size={15} />Send message</button>
        <div className="rw-divider"><span>or send a saved message</span></div>
        <div className="rw-quick">{quickMessages.map(message => editing === message.id
          ? <div className="rw-quick-item editing" key={message.id}><b>{message.label}</b><textarea rows={3} autoFocus value={draft} onChange={event => setDraft(event.target.value)} /><div><button type="button" className="button button-quiet small" onClick={() => setEditing(null)}>Cancel</button><button type="button" className="button button-primary small" disabled={!draft.trim()} onClick={() => saveEdit(message)}>Save</button></div></div>
          : <div className="rw-quick-item" key={message.id}>
            <button type="button" className="rw-quick-send" onClick={() => deliver(message.label, message.body)} title={`Send to ${recipient.name}`}><b>{message.label}</b><small>{message.body}</small></button>
            <button type="button" className="rw-quick-edit" aria-label={`Edit ${message.label}`} title="Edit wording" onClick={() => { setEditing(message.id); setDraft(message.body); }}><Pencil size={14} /></button>
          </div>)}</div>
      </section>

      <section className="rw-thread">
        <Toolbar>
          <SearchField value={query} onChange={setQuery} placeholder="Search messages" />
          <Segmented label="Mailbox" value={box} onChange={setBox} options={[{ label: 'All', count: items.length }, { label: 'Received', count: items.length - sentCount }, { label: 'Sent', count: sentCount }]} />
        </Toolbar>
        {visible.length ? <div className="rw-messages">{visible.map(item => <article className={`rw-message ${isSent(item) ? 'sent' : ''}`} key={item.id}>
          <span className="kit-avatar">{initialsOf(isSent(item) ? item.toRole : item.fromRole)}</span>
          <div>
            <header><b>{item.subject}</b><time>{new Date(item.sentAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</time></header>
            <small>{isSent(item) ? `To ${item.toRole} · ${item.toId}` : `From ${item.fromRole} · ${item.fromId}`}</small>
            <p>{item.body}</p>
          </div>
        </article>)}</div> : <EmptyState icon={MessageSquare} title={items.length ? 'No messages match' : 'No messages yet'}>{items.length ? 'Try another mailbox or search term.' : 'Messages you send or receive will appear here.'}</EmptyState>}
      </section>
    </div>
    <div className="data-note"><ShieldCheck size={14} /> Messages are local demo records routed by role. Nothing is emailed or sent outside this workspace.</div>
  </div>;
}

/* ------------------------------------------------------------------ Shared opportunities */

export function SharedOpportunitiesWorkspace({ role, onAction }) {
  const isStudent = role === 'Student';
  const [items, setItems] = useState(() => intelligence.sharedOpportunities(isStudent ? currentStudentId() : undefined));
  const [selectedName, setSelectedName] = useState(() => opportunities[0]?.name || '');
  const sections = [...new Set(students.map(student => student.section))].sort();
  const [audience, setAudience] = useState('All students');
  const [note, setNote] = useState('');
  const [query, setQuery] = useState('');
  const selected = opportunities.find(item => item.name === selectedName) || null;
  const recipients = audience === 'All students' ? students : students.filter(student => student.section === audience);
  const share = () => {
    if (!selected) { feedback(onAction, 'No opportunity selected.'); return; }
    attempt(onAction, () => { const item = intelligence.shareOpportunity(selected, recipients.map(student => student.id), note, role, demoActors[role]?.actorId); setItems([item, ...items]); setNote(''); feedback(onAction, `${selected.name} sent to ${recipients.length} students.`); });
  };
  const needle = query.trim().toLowerCase();
  const visible = items.filter(item => !needle || `${item.opportunity} ${item.sharedBy} ${item.note || ''}`.toLowerCase().includes(needle));

  return <div className="kit-workspace">
    <StatTiles items={[
      { label: isStudent ? 'Shared with you' : 'Shares recorded', value: items.length, hint: isStudent ? 'From your department' : 'Sent to students', icon: Inbox, tone: 'blue' },
      { label: 'Open opportunities', value: opportunities.length, hint: 'Published in Placement', icon: BriefcaseBusiness, tone: 'violet' },
      ...(isStudent ? [] : [{ label: 'Students reached', value: new Set(items.flatMap(item => item.sharedWith || [])).size, hint: 'Received at least one share', icon: Users, tone: 'green' }])
    ]} />
    {!isStudent && <section className="panel rw-share">
      <div className="eyebrow">SHARE AN OPPORTUNITY</div>
      {opportunities.length ? <>
        <div className="rw-share-grid">
          <label>Opportunity<select value={selectedName} onChange={event => setSelectedName(event.target.value)}>{opportunities.map(item => <option key={item.name}>{item.name}</option>)}</select></label>
          <label>Why it is relevant<input value={note} onChange={event => setNote(event.target.value)} placeholder="Optional note shown to students" /></label>
        </div>
        <div className="rw-share-foot">
          <Segmented label="Audience" value={audience} onChange={setAudience} options={['All students', ...sections].map(label => ({ label, count: label === 'All students' ? students.length : students.filter(student => student.section === label).length }))} />
          <span className="kit-spacer" />
          {selected && <div className="kit-chips">{(selected.skills || []).map(skill => <MetaChip key={skill}>{skill}</MetaChip>)}<MetaChip icon={CalendarDays} tone="amber">Apply by {selected.deadline}</MetaChip></div>}
          <button type="button" className="button button-primary" onClick={share} disabled={!selected || !recipients.length}><Send size={15} />Send to {recipients.length} students</button>
        </div>
      </> : <p className="drawer-note">No opportunities are published yet. Add one in Placement first.</p>}
    </section>}
    {items.length > 3 && <Toolbar><SearchField value={query} onChange={setQuery} placeholder="Search shared opportunities" /></Toolbar>}
    {visible.length ? <div className="kit-cards">{visible.map(item => <article className="kit-card" key={item.id}>
      <div className="kit-card-head"><span className="rw-icon"><BriefcaseBusiness size={19} /></span><div className="kit-card-title"><small>Shared {item.sharedAt}</small><h3>{item.opportunity}</h3>{item.note && <p>{item.note}</p>}</div></div>
      <div className="kit-chips"><MetaChip icon={UserRound}>By {item.sharedBy}</MetaChip><MetaChip icon={Users} tone="blue">{(item.sharedWith || []).length} students</MetaChip></div>
    </article>)}</div> : <EmptyState icon={BriefcaseBusiness} title={items.length ? 'No shares match this search' : isStudent ? 'Nothing has been shared with you yet' : 'No opportunities shared yet'}>{isStudent ? 'Opportunities your tutor or department recommends will appear here.' : 'Pick an opportunity and an audience above to share it.'}</EmptyState>}
    <div className="data-note"><ShieldCheck size={14} /> Sharing creates a department message for review. It does not submit an application for any student.</div>
  </div>;
}

/* ------------------------------------------------------------------ Department issues */

const issueFlow = ['Reported', 'Under Review', 'Action Planned', 'In Progress', 'Escalated', 'Resolved', 'Closed'];
const issueSeed = [
  { id: 'DI-001', title: 'CSE-B attendance concern', category: 'Class attendance', affected: 'CSE · B', evidence: '5 of 12 visible students below 75% attendance', owner: 'Tutor coordination cell', priority: 'High', status: 'Under Review', due: '2026-10-28' },
  { id: 'DI-002', title: 'Database Systems assessment support', category: 'Subject performance', affected: 'CS302 · CSE cohorts', evidence: 'CIA average below the department review threshold in the sample ledger', owner: 'Faculty course team', priority: 'Medium', status: 'Action Planned', due: '2026-11-04' },
  { id: 'DI-003', title: 'Cloud lab capacity review', category: 'Infrastructure', affected: 'Semester 7', evidence: 'Requested lab capacity exceeds the preferred teaching slot in the demo schedule', owner: 'Department office', priority: 'Medium', status: 'Reported', due: '2026-10-31' }
];

export function DepartmentIssuesWorkspace({ onAction }) {
  const [items, setItems] = useState(issueSeed);
  const [query, setQuery] = useState('');
  const [bucket, setBucket] = useState('All');
  const [layout, setLayout] = useState('grid');
  const closed = item => ['Resolved', 'Closed'].includes(item.status);
  const inBucket = (item, name) => name === 'All' || (name === 'Open' ? !closed(item) : name === 'High priority' ? item.priority === 'High' : closed(item));
  const needle = query.trim().toLowerCase();
  const visible = items.filter(item => inBucket(item, bucket) && (!needle || `${item.id} ${item.title} ${item.category} ${item.owner} ${item.affected}`.toLowerCase().includes(needle)));
  const move = (item, status) => { setItems(items.map(row => row.id === item.id ? { ...row, status } : row)); onAction(`${item.id} moved to ${status}`); };

  return <div className="kit-workspace">
    <StatTiles items={[
      { label: 'Issues under review', value: items.filter(item => !closed(item)).length, hint: 'Open at department level', icon: Flag, tone: 'blue', active: bucket === 'Open', onClick: () => setBucket(bucket === 'Open' ? 'All' : 'Open') },
      { label: 'High priority', value: items.filter(item => item.priority === 'High').length, hint: 'Needs attention first', icon: AlertTriangle, tone: 'red', active: bucket === 'High priority', onClick: () => setBucket(bucket === 'High priority' ? 'All' : 'High priority') },
      { label: 'Escalated', value: items.filter(item => item.status === 'Escalated').length, hint: 'Raised beyond the owner', icon: Hourglass, tone: 'amber' },
      { label: 'Resolved', value: items.filter(closed).length, hint: 'Resolved or closed', icon: CheckCircle2, tone: 'green', active: bucket === 'Resolved', onClick: () => setBucket(bucket === 'Resolved' ? 'All' : 'Resolved') }
    ]} />
    <Toolbar>
      <SearchField value={query} onChange={setQuery} placeholder="Search issue, owner or scope" />
      <Segmented label="Show" value={bucket} onChange={setBucket} options={['All', 'Open', 'High priority', 'Resolved'].map(label => ({ label, count: items.filter(item => inBucket(item, label)).length }))} />
      <span className="kit-spacer" />
      <LayoutToggle value={layout} onChange={setLayout} />
    </Toolbar>
    {visible.length ? <div className={`kit-cards ${layout}`}>{visible.map(item => {
      const step = issueFlow.indexOf(item.status);
      return <article className={`kit-card tone-${closed(item) ? 'green' : item.priority === 'High' || item.status === 'Escalated' ? 'red' : 'amber'}`} key={item.id}>
        <div className="kit-card-head">
          <DateBadge date={item.due} tone={closed(item) ? 'green' : item.priority === 'High' ? 'red' : 'amber'} />
          <div className="kit-card-title"><small>{item.id} · {item.category}</small><h3>{item.title}</h3><p>{item.evidence}</p></div>
          <StatusPill status={item.status} />
        </div>
        <div className="kit-chips"><MetaChip icon={Users} tone="blue">{item.affected}</MetaChip><MetaChip icon={UserRound}>{item.owner}</MetaChip><MetaChip icon={Flag} tone={item.priority === 'High' ? 'red' : 'amber'}>{item.priority} priority</MetaChip></div>
        <ol className="rw-steps kit-list-hide" aria-label={`Progress: ${item.status}`}>{issueFlow.filter(name => name !== 'Escalated' || item.status === 'Escalated').map(name => <li key={name} className={issueFlow.indexOf(name) < step ? 'done' : name === item.status ? 'current' : ''}><i />{name}</li>)}</ol>
        <div className="kit-card-foot"><span className="kit-spacer" />
          <select aria-label={`Status of ${item.id}`} value={item.status} onChange={event => move(item, event.target.value)}>{issueFlow.map(status => <option key={status}>{status}</option>)}</select>
          {!closed(item) && <button type="button" className="button button-primary small" onClick={() => move(item, issueFlow.slice(step + 1).find(name => name !== 'Escalated'))}><Check size={15} />Advance</button>}
          {!closed(item) && item.status !== 'Escalated' && <button type="button" className="button button-outline small" onClick={() => move(item, 'Escalated')}><X size={15} />Escalate</button>}
        </div>
      </article>;
    })}</div> : <EmptyState icon={Flag} title="No issues match these filters">Try another view or clear the search.</EmptyState>}
    <div className="data-note"><BookOpen size={14} /> These records aggregate evidence affecting several students or teaching operations. Individual mentoring details stay with tutors and assigned staff.</div>
  </div>;
}
