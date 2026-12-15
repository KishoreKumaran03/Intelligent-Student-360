import { useMemo, useState } from 'react';
import { AlertTriangle, CalendarDays, Check, CheckCircle2, ClipboardCheck, Clock3, FileText, FileUp, Hourglass, MapPin, ShieldCheck, X } from 'lucide-react';
import { authorizationService } from '../services/authorizationService';
import { eventScheduleService } from '../services/eventScheduleService';
import { workflowService } from '../services/workflowService';
import { DateBadge, EmptyState, LayoutToggle, MetaChip, SearchField, Segmented, StatTiles, StatusPill, Toolbar, initialsOf } from '../components/WorkspaceKit';

const isOpen = status => !['Approved', 'Rejected', 'Completed'].includes(status);

export default function EventsWorkspace({ role, onAction }) {
  const [revision, setRevision] = useState(0);
  const [tab, setTab] = useState('Calendar');
  const [query, setQuery] = useState('');
  const [venue, setVenue] = useState('All venues');
  const [layout, setLayout] = useState('grid');
  const events = useMemo(() => eventScheduleService.list(role), [role, revision]);
  const requests = useMemo(() => workflowService.listRequests(role).filter(item => /event|od/i.test(item.type)), [role, revision]);
  const canApprove = authorizationService.can(role, 'event.approve.department');
  const facultyView = role === 'Faculty';
  const venues = [...new Set(events.map(event => event.venue))].sort();
  const overlaps = events.filter(event => event.teachingConflict).length;
  const openRequests = requests.filter(item => isOpen(item.status));
  const needle = query.trim().toLowerCase();
  const shownEvents = events.filter(event => (venue === 'All venues' || event.venue === venue) && (!needle || `${event.id} ${event.title} ${event.description} ${event.venue}`.toLowerCase().includes(needle)));
  const shownRequests = requests.filter(item => !needle || `${item.id} ${item.who} ${item.type} ${item.reason}`.toLowerCase().includes(needle));

  const decide = (item, decision) => {
    try {
      workflowService.decideRequest(item.id, decision, decision === 'Approved' ? 'Event participation approved by department.' : 'Event participation declined by department.', role);
      onAction(`${item.id} ${decision.toLowerCase()} by HOD`);
      setRevision(revision + 1);
    } catch (error) { onAction(error instanceof Error ? error.message : 'Decision failed'); }
  };

  return <div className="kit-workspace">
    <StatTiles items={[
      { label: 'Upcoming events', value: events.length, hint: `${venues.length} venue${venues.length === 1 ? '' : 's'} in use`, icon: CalendarDays, tone: 'blue', active: tab === 'Calendar', onClick: () => setTab('Calendar') },
      { label: 'Requests awaiting decision', value: openRequests.length, hint: canApprove ? 'Routed to you' : 'In your workflow scope', icon: Hourglass, tone: 'amber', active: tab === 'Requests', onClick: () => setTab('Requests') },
      facultyView
        ? { label: 'Teaching overlaps', value: overlaps, hint: overlaps ? 'Arrange coverage' : 'No clashes with your slots', icon: AlertTriangle, tone: overlaps ? 'red' : 'green' }
        : { label: 'Requests decided', value: requests.length - openRequests.length, hint: 'Approved or rejected', icon: CheckCircle2, tone: 'green' }
    ]} />

    <Toolbar>
      <SearchField value={query} onChange={setQuery} placeholder={tab === 'Calendar' ? 'Search events or venues' : 'Search requests or students'} />
      <Segmented label="View" value={tab} onChange={setTab} options={[{ label: 'Calendar', count: events.length }, { label: 'Requests', count: requests.length }]} />
      <span className="kit-spacer" />
      {tab === 'Calendar' && <select aria-label="Venue" value={venue} onChange={event => setVenue(event.target.value)}><option>All venues</option>{venues.map(name => <option key={name}>{name}</option>)}</select>}
      <LayoutToggle value={layout} onChange={setLayout} />
      {role === 'HOD' && authorizationService.can(role, 'import.create.department') && <button type="button" className="button button-outline" onClick={() => onAction('Event participant import is available in Data Quality')}><FileUp size={15} />Import participants</button>}
    </Toolbar>

    {tab === 'Calendar' && (shownEvents.length
      ? <div className={`kit-cards ${layout}`}>{shownEvents.map(event => <article className={`kit-card ${event.teachingConflict ? 'tone-red' : ''}`} key={event.id}>
        <div className="kit-card-head">
          <DateBadge date={event.date} tone={event.teachingConflict ? 'red' : 'blue'} />
          <div className="kit-card-title"><small>{event.id}</small><h3>{event.title}</h3><p>{event.description}</p></div>
        </div>
        <div className="kit-chips">
          <MetaChip icon={Clock3}>{event.start}–{event.end}</MetaChip>
          <MetaChip icon={MapPin}>{event.venue}</MetaChip>
          {facultyView && (event.teachingConflict
            ? <MetaChip icon={AlertTriangle} tone="red">Overlaps {event.conflictCourse} · {event.conflictStart}–{event.conflictEnd}</MetaChip>
            : <MetaChip icon={Check} tone="blue">Outside your teaching hours</MetaChip>)}
        </div>
      </article>)}</div>
      : <EmptyState icon={CalendarDays} title={events.length ? 'No events match these filters' : 'No upcoming department events'}>{events.length ? 'Try another venue or search term.' : 'Events appear here once they are scheduled for this role.'}</EmptyState>)}

    {tab === 'Requests' && (shownRequests.length
      ? <div className={`kit-cards ${layout}`}>{shownRequests.map(item => {
        const decidable = canApprove && workflowService.canDecideRequest(item, role);
        return <article className={`kit-card tone-${item.status === 'Approved' ? 'green' : item.status === 'Rejected' ? 'red' : 'amber'}`} key={item.id}>
          <div className="kit-card-head">
            <span className="kit-avatar" style={{ width: 42, height: 42, fontSize: 13 }}>{initialsOf(item.who)}</span>
            <div className="kit-card-title"><small>{item.id} · {item.type}</small><h3>{item.who}</h3><p>{item.reason}</p></div>
            <StatusPill status={item.status} />
          </div>
          <div className="kit-chips">
            {item.date && <MetaChip icon={CalendarDays}>Submitted {item.date}</MetaChip>}
            {item.supportingDocument ? <MetaChip icon={FileText} tone="blue">{item.supportingDocument.name}</MetaChip> : <MetaChip icon={FileText}>No document attached</MetaChip>}
          </div>
          {decidable && <div className="kit-card-foot"><span className="kit-spacer" />
            <button type="button" className="button button-outline small" onClick={() => decide(item, 'Rejected')}><X size={15} />Reject</button>
            <button type="button" className="button button-primary small" onClick={() => decide(item, 'Approved')}><Check size={15} />Approve</button>
          </div>}
        </article>;
      })}</div>
      : <EmptyState icon={ClipboardCheck} title={requests.length ? 'No requests match this search' : 'No event requests in your queue'}>{requests.length ? 'Clear the search to see every request.' : 'Event and on-duty requests routed to this role will appear here.'}</EmptyState>)}

    <div className="data-note"><ShieldCheck size={14} /> Event reminders appear in Notifications during the 24 hours before an event. Timetable and event details are synthetic demo records.</div>
  </div>;
}
