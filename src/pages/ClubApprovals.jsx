import { useMemo, useState } from 'react';
import { AlertTriangle, CalendarCheck2, Check, CheckCheck, CheckCircle2, ChevronDown, Clock3, Download, FileText, Hourglass, MapPin, ShieldCheck, Users, X, XCircle } from 'lucide-react';
import { students } from '../data/mock';
import { studentReservationService } from '../services/studentReservationService';
import { notificationService } from '../services/notificationService';
import { DateBadge, EmptyState, LayoutToggle, MetaChip, SearchField, Segmented, StatTiles, StatusPill, Toolbar, initialsOf } from '../components/WorkspaceKit';
import '../styles/club-approvals.css';

const PENDING = 'Pending Approval';
const toneFor = status => (status === 'Approved' ? 'green' : status === 'Rejected' ? 'red' : 'amber');

/** Requests that share a venue and date with another live (not rejected) request. */
export function findVenueClashes(items) {
  const clashes = {};
  const live = items.filter(item => item.status !== 'Rejected');
  for (const item of live) {
    const others = live.filter(other => other.id !== item.id && other.venue === item.venue && other.date === item.date);
    if (others.length) clashes[item.id] = others.map(other => other.id);
  }
  return clashes;
}

function formatReviewed(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function exportQueueCsv(rows) {
  const quote = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
  const header = ['Request', 'Club', 'Event', 'Type', 'Date', 'Time', 'Venue', 'Attendees', 'Student', 'Status', 'Reviewed by', 'Decision note'];
  const lines = rows.map(row => [row.id, row.club, row.event, row.type, row.date, row.time, row.venue, row.participants, row.studentId, row.status, row.reviewedBy, row.decisionNote].map(quote).join(','));
  const blob = new Blob([[header.map(quote).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'club-space-requests.csv';
  link.click();
  URL.revokeObjectURL(link.href);
}

function RequestCard({ item, clashWith, onDecide }) {
  const [docOpen, setDocOpen] = useState(false);
  const [mode, setMode] = useState(null); // null | 'Approved' | 'Rejected'
  const [note, setNote] = useState('');
  const student = students.find(row => row.id === item.studentId);
  const pending = item.status === PENDING;
  const noteRequired = mode === 'Rejected';
  const submit = () => { if (noteRequired && !note.trim()) return; onDecide(item, mode, note); setMode(null); setNote(''); };

  return <article className={`kit-card club-card tone-${toneFor(item.status)}`}>
    <div className="kit-card-head">
      <DateBadge date={item.date} tone={toneFor(item.status)} />
      <div className="kit-card-title">
        <small>{item.id} · {item.type || 'Event'}</small>
        <h3>{item.event}</h3>
        <p>{item.purpose}</p>
      </div>
      <StatusPill status={pending ? 'Awaiting decision' : item.status} />
    </div>

    <div className="kit-chips kit-list-meta">
      <MetaChip icon={Users} tone="blue">{item.club}</MetaChip>
      <MetaChip icon={Clock3}>{item.time}</MetaChip>
      <MetaChip icon={MapPin}>{item.venue}</MetaChip>
      <MetaChip icon={Users}>{item.participants} attendees</MetaChip>
      {clashWith && <MetaChip icon={AlertTriangle} tone="red">Same venue and date as {clashWith.join(', ')}</MetaChip>}
    </div>

    {item.evidence
      ? <div className={`club-doc kit-list-hide ${docOpen ? 'open' : ''}`}>
        <button type="button" className="club-doc-toggle" aria-expanded={docOpen} onClick={() => setDocOpen(!docOpen)}>
          <span className="club-doc-icon"><FileText size={17} /></span>
          <span><b>{item.evidence.fileName}</b><small>{item.evidence.sections.length} sections · submitted {item.evidence.submittedAt}</small></span>
          <ChevronDown size={16} />
        </button>
        {docOpen && <div className="club-doc-body">
          <h4>{item.evidence.title}</h4>
          {item.evidence.sections.map(section => <div key={section.heading}><b>{section.heading}</b><p>{section.body}</p></div>)}
          <small>Fictional demonstration attachment.</small>
        </div>}
      </div>
      : <div className="club-doc missing kit-list-hide"><AlertTriangle size={15} /> No supporting document was attached to this request.</div>}

    {!pending && <div className={`club-decision kit-list-hide tone-${toneFor(item.status)}`}>
      {item.status === 'Approved' ? <CheckCircle2 size={17} /> : <XCircle size={17} />}
      <div><b>{item.status}{item.reviewedBy ? ` by ${item.reviewedBy}` : ''}</b>{item.reviewedAt && <small>{formatReviewed(item.reviewedAt)}</small>}{item.decisionNote && <p>{item.decisionNote}</p>}</div>
    </div>}

    {mode && <div className="club-composer kit-list-hide">
      <label htmlFor={`note-${item.id}`}>{noteRequired ? 'Reason for rejecting (sent to the student)' : 'Note for the student (optional)'}</label>
      <textarea id={`note-${item.id}`} rows={2} autoFocus value={note} onChange={event => setNote(event.target.value)} placeholder={noteRequired ? 'For example: the hall is booked for an exam; please pick another date.' : 'For example: approved; collect the projector from the lab office.'} />
      <div className="club-composer-actions">
        <button type="button" className="button button-quiet small" onClick={() => { setMode(null); setNote(''); }}>Cancel</button>
        <button type="button" className={`button small ${noteRequired ? 'button-danger' : 'button-primary'}`} disabled={noteRequired && !note.trim()} onClick={submit}>{noteRequired ? 'Confirm rejection' : 'Confirm approval'}</button>
      </div>
    </div>}

    <div className="kit-card-foot">
      <span className="kit-person"><span className="kit-avatar">{initialsOf(student?.name || item.studentId)}</span><span><b>{student?.name || 'Student organiser'}</b><small>{item.studentId} · club secretary</small></span></span>
      <span className="kit-spacer" />
      {pending && !mode && <div className="club-actions">
        <button type="button" className="button button-outline small" onClick={() => setMode('Rejected')}><X size={15} />Reject</button>
        <button type="button" className="button button-outline small" onClick={() => setMode('Approved')}>Approve with note</button>
        <button type="button" className="button button-primary small" onClick={() => onDecide(item, 'Approved', '')}><Check size={15} />Approve</button>
      </div>}
    </div>
  </article>;
}

export default function ClubSpaceRequestsWorkspace({ onAction }) {
  const [items, setItems] = useState(() => studentReservationService.reviewQueue('HOD'));
  const [banner, setBanner] = useState(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('All');
  const [club, setClub] = useState('All clubs');
  const [sort, setSort] = useState('date');
  const [layout, setLayout] = useState('grid');
  const [confirmBulk, setConfirmBulk] = useState(false);

  const clashes = useMemo(() => findVenueClashes(items), [items]);
  const clubs = useMemo(() => [...new Set(items.map(item => item.club))].sort(), [items]);
  const pendingItems = items.filter(item => item.status === PENDING);
  const counts = { All: items.length, Pending: pendingItems.length, Approved: items.filter(item => item.status === 'Approved').length, Rejected: items.filter(item => item.status === 'Rejected').length };
  const attendees = items.filter(item => item.status !== 'Rejected').reduce((sum, item) => sum + (Number(item.participants) || 0), 0);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = items.filter(item =>
      (status === 'All' || (status === 'Pending' ? item.status === PENDING : item.status === status))
      && (club === 'All clubs' || item.club === club)
      && (!needle || `${item.id} ${item.event} ${item.club} ${item.venue} ${item.studentId} ${item.purpose}`.toLowerCase().includes(needle)));
    const order = { date: (a, b) => String(a.date).localeCompare(String(b.date)), size: (a, b) => (b.participants || 0) - (a.participants || 0), status: (a, b) => (a.status === PENDING ? 0 : 1) - (b.status === PENDING ? 0 : 1) || String(a.date).localeCompare(String(b.date)) };
    return [...rows].sort(order[sort]);
  }, [items, query, status, club, sort]);

  const applyDecision = (item, decision, note) => {
    const updated = studentReservationService.decide(item.id, decision, note, 'HOD');
    notificationService.createForRecipient({ role: 'Student', id: updated.studentId, title: `Club space request ${decision.toLowerCase()}`, message: `${updated.club} · ${updated.event} · ${decision}.`, target: { type: 'reservation', id: updated.id, page: 'Event Reservations' } }, 'HOD');
  };
  const decide = (item, decision, note) => {
    try {
      applyDecision(item, decision, note);
      setItems(studentReservationService.reviewQueue('HOD'));
      setBanner({ tone: decision === 'Approved' ? 'green' : 'red', text: `${item.id} ${decision.toLowerCase()}. The student was notified.` });
      onAction(`${item.id} ${decision.toLowerCase()}`);
    } catch (error) { setBanner({ tone: 'red', text: error instanceof Error ? error.message : 'Unable to update reservation.' }); }
  };
  const bulkTargets = pendingItems.filter(item => !clashes[item.id]);
  const approveAll = () => {
    let done = 0;
    try { for (const item of bulkTargets) { applyDecision(item, 'Approved', ''); done += 1; } }
    catch (error) { setBanner({ tone: 'red', text: error instanceof Error ? error.message : 'Unable to update reservations.' }); }
    setItems(studentReservationService.reviewQueue('HOD'));
    setConfirmBulk(false);
    if (done) { setBanner({ tone: 'green', text: `${done} request${done === 1 ? '' : 's'} approved. Each student was notified.` }); onAction(`${done} club space request${done === 1 ? '' : 's'} approved`); }
  };

  return <div className="kit-workspace">
    <StatTiles items={[
      { label: 'Awaiting decision', value: counts.Pending, hint: counts.Pending ? 'Needs your review' : 'Queue is clear', icon: Hourglass, tone: 'amber', active: status === 'Pending', onClick: () => setStatus(status === 'Pending' ? 'All' : 'Pending') },
      { label: 'Approved', value: counts.Approved, hint: 'Space confirmed', icon: CalendarCheck2, tone: 'green', active: status === 'Approved', onClick: () => setStatus(status === 'Approved' ? 'All' : 'Approved') },
      { label: 'Venue clashes', value: Object.keys(clashes).length, hint: Object.keys(clashes).length ? 'Same venue and date' : 'No double bookings', icon: AlertTriangle, tone: Object.keys(clashes).length ? 'red' : 'blue' },
      { label: 'Expected attendees', value: attendees, hint: `Across ${items.filter(item => item.status !== 'Rejected').length} live requests`, icon: Users, tone: 'violet' }
    ]} />

    <Toolbar>
      <SearchField value={query} onChange={setQuery} placeholder="Search event, club, venue or student" />
      <Segmented label="Status" value={status} onChange={setStatus} options={['All', 'Pending', 'Approved', 'Rejected'].map(label => ({ label, count: counts[label] }))} />
      <span className="kit-spacer" />
      <select aria-label="Club" value={club} onChange={event => setClub(event.target.value)}><option>All clubs</option>{clubs.map(name => <option key={name}>{name}</option>)}</select>
      <select aria-label="Sort" value={sort} onChange={event => setSort(event.target.value)}><option value="date">Sort: event date</option><option value="status">Sort: pending first</option><option value="size">Sort: largest first</option></select>
      <LayoutToggle value={layout} onChange={setLayout} />
      <button type="button" className="button button-outline" onClick={() => exportQueueCsv(visible)} disabled={!visible.length}><Download size={15} />Export CSV</button>
      {bulkTargets.length > 1 && (confirmBulk
        ? <><button type="button" className="button button-primary" onClick={approveAll}><CheckCheck size={15} />Confirm {bulkTargets.length} approvals</button><button type="button" className="button button-quiet" onClick={() => setConfirmBulk(false)}>Cancel</button></>
        : <button type="button" className="button button-primary" onClick={() => setConfirmBulk(true)}><CheckCheck size={15} />Approve {bulkTargets.length} pending</button>)}
    </Toolbar>

    {banner && <div className={`kit-banner tone-${banner.tone}`} role="status">{banner.tone === 'red' ? <XCircle size={17} /> : <CheckCircle2 size={17} />}{banner.text}<button type="button" aria-label="Dismiss" onClick={() => setBanner(null)}><X size={15} /></button></div>}

    {visible.length
      ? <div className={`kit-cards ${layout}`}>{visible.map(item => <RequestCard key={item.id} item={item} clashWith={clashes[item.id]} onDecide={decide} />)}</div>
      : <EmptyState title={items.length ? 'No requests match these filters' : 'No club space requests yet'} action={items.length ? <button type="button" className="button button-outline small" onClick={() => { setQuery(''); setStatus('All'); setClub('All clubs'); }}>Clear filters</button> : null}>
        {items.length ? 'Try a different status, club or search term.' : 'Requests appear here when a club secretary reserves a room or lab for an event.'}
      </EmptyState>}

    <div className="data-note"><ShieldCheck size={14} /> Only the HOD can decide these requests. Each decision is recorded with reviewer, time and note, and the student is notified.</div>
  </div>;
}
