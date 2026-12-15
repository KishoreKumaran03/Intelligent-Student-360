import { useState } from 'react';
import { CalendarClock, CalendarDays, Check, CheckCheck, CheckCircle2, ClipboardCheck, Clock3, FileText, Hourglass, Inbox, MapPin, MessageSquareMore, Plus, ShieldCheck, UserRound, X } from 'lucide-react';
import { currentStudentId, authorizationService } from '../services/authorizationService';
import { studentAccessService } from '../services/studentAccessService';
import { workflowService } from '../services/workflowService';
import { EmptyState, LayoutToggle, MetaChip, SearchField, Segmented, StatTiles, StatusPill, Toolbar, initialsOf } from '../components/WorkspaceKit';
import '../styles/queue-workspaces.css';

const OPEN_STATES = ['Pending', 'Under review', 'Needs information'];
const CLOSED_STATES = ['Approved', 'Rejected', 'Completed', 'Cancelled'];
const toneForStatus = status => (['Approved', 'Completed'].includes(status) ? 'green' : ['Rejected', 'Cancelled'].includes(status) ? 'red' : OPEN_STATES.includes(status) ? 'amber' : 'blue');

/** Requests and approvals queue, for every role. `AttachmentControl` renders the student's document picker. */
export function RequestsWorkspace({ role, onEvidence, onAction, AttachmentControl }) {
  const [revision, setRevision] = useState(0);
  const [notes, setNotes] = useState({});
  const [query, setQuery] = useState('');
  const [bucket, setBucket] = useState('All');
  const [type, setType] = useState('All types');
  const [layout, setLayout] = useState('grid');
  const items = workflowService.listRequests(role);
  const student = role === 'Student';
  const mutate = (run, message) => { try { run(); setRevision(revision + 1); onAction(message); } catch (error) { onAction(error instanceof Error ? error.message : 'Request action failed'); } };

  const inBucket = (item, name) => name === 'All' || (name === 'Open' ? OPEN_STATES.includes(item.status) : item.status === name);
  const buckets = ['All', 'Open', 'Approved', 'Rejected', 'Completed'].map(label => ({ label, count: items.filter(item => inBucket(item, label)).length })).filter(option => option.count || ['All', 'Open'].includes(option.label));
  const types = [...new Set(items.map(item => item.type))].sort();
  const needle = query.trim().toLowerCase();
  const visible = items.filter(item => inBucket(item, bucket) && (type === 'All types' || item.type === type) && (!needle || `${item.id} ${item.who} ${item.type} ${item.reason}`.toLowerCase().includes(needle)));
  const open = items.filter(item => OPEN_STATES.includes(item.status)).length;

  return <div className="kit-workspace">
    <StatTiles items={[
      { label: student ? 'My requests' : 'Routed to you', value: items.length, hint: student ? 'Submitted by you' : 'Within your role and scope', icon: Inbox, tone: 'blue', active: bucket === 'All', onClick: () => setBucket('All') },
      { label: student ? 'Awaiting review' : 'Needs a decision', value: open, hint: open ? 'Pending, under review or needs information' : 'Nothing waiting', icon: Hourglass, tone: 'amber', active: bucket === 'Open', onClick: () => setBucket('Open') },
      { label: 'Approved', value: items.filter(item => item.status === 'Approved').length, hint: 'Decision recorded', icon: CheckCircle2, tone: 'green', active: bucket === 'Approved', onClick: () => setBucket('Approved') },
      { label: 'Completed', value: items.filter(item => item.status === 'Completed').length, hint: 'Execution verified', icon: CheckCheck, tone: 'violet', active: bucket === 'Completed', onClick: () => setBucket('Completed') }
    ]} />

    <Toolbar>
      <SearchField value={query} onChange={setQuery} placeholder={student ? 'Search your requests' : 'Search request, student or reason'} />
      <Segmented label="Status" value={bucket} onChange={setBucket} options={buckets} />
      <span className="kit-spacer" />
      <select aria-label="Request type" value={type} onChange={event => setType(event.target.value)}><option>All types</option>{types.map(name => <option key={name}>{name}</option>)}</select>
      <LayoutToggle value={layout} onChange={setLayout} />
    </Toolbar>

    {visible.length ? <div className={`kit-cards ${layout}`}>{visible.map(item => {
      const closed = CLOSED_STATES.includes(item.status);
      const decidable = !student && workflowService.canDecideRequest(item, role) && !closed;
      return <article className={`kit-card tone-${toneForStatus(item.status)}`} key={item.id}>
        <div className="kit-card-head">
          <span className="kit-avatar queue-avatar">{student ? <ClipboardCheck size={18} /> : initialsOf(item.who)}</span>
          <div className="kit-card-title"><small>{item.id} · {item.type}</small><h3>{student ? item.type : item.who}</h3><p>{item.reason}</p></div>
          <StatusPill status={item.status} />
        </div>
        <div className="kit-chips">
          <MetaChip icon={CalendarDays}>Submitted {item.date}</MetaChip>
          {item.reviewer && <MetaChip icon={UserRound}>Reviewer: {item.reviewer}</MetaChip>}
          {item.supportingDocument && <MetaChip icon={FileText} tone="blue">{item.supportingDocument.name}</MetaChip>}
          {item.nextAction && <MetaChip icon={Clock3} tone="amber">{item.nextAction}</MetaChip>}
        </div>

        {decidable && <input className="queue-note kit-list-hide" aria-label={`Decision rationale for ${item.id}`} placeholder="Decision rationale (recorded in the audit trail)" value={notes[item.id] || ''} onChange={event => setNotes({ ...notes, [item.id]: event.target.value })} />}
        {student && item.status === 'Needs information' && <div className="queue-inline kit-list-hide">
          <input aria-label={`Additional information for ${item.id}`} placeholder="Provide the requested information" value={notes[item.id] || ''} onChange={event => setNotes({ ...notes, [item.id]: event.target.value })} />
          <button type="button" className="button button-primary small" onClick={() => mutate(() => workflowService.updateOwnRequest(item.id, 'provide_information', notes[item.id] || '', 'Student'), 'Information sent to reviewer')}>Send</button>
        </div>}

        <div className="kit-card-foot">
          {student && !closed && AttachmentControl && <AttachmentControl requestId={item.id} onAttached={() => { setRevision(revision + 1); onAction('Document attached to your request'); }} onError={onAction} />}
          <span className="kit-spacer" />
          {student && !closed && <button type="button" className="button button-outline small" onClick={() => mutate(() => workflowService.updateOwnRequest(item.id, 'cancel', 'Cancelled by requester', 'Student'), 'Request withdrawn')}><X size={15} />Withdraw</button>}
          {!student && <button type="button" className="button button-quiet small" onClick={onEvidence}>Details</button>}
          {decidable && <>
            <button type="button" className="button button-outline small" onClick={() => mutate(() => workflowService.decideRequest(item.id, 'Needs information', notes[item.id]?.trim() || 'Additional information requested by assigned reviewer.', role), `${item.id} returned for information`)}><MessageSquareMore size={15} />Ask for info</button>
            <button type="button" className="button button-outline small" onClick={() => mutate(() => workflowService.decideRequest(item.id, 'Rejected', notes[item.id]?.trim() || 'Rejected by assigned reviewer.', role), `${item.id} rejected`)}><X size={15} />Reject</button>
            <button type="button" className="button button-primary small" onClick={() => mutate(() => workflowService.decideRequest(item.id, 'Approved', notes[item.id]?.trim() || 'Approved by assigned reviewer.', role), `${item.id} approved`)}><Check size={15} />Approve</button>
          </>}
          {role === 'HOD' && item.status === 'Approved' && <button type="button" className="button button-primary small" onClick={() => mutate(() => workflowService.completeRequest(item.id, 'Execution verified by department', role), 'Request marked completed after execution')}><CheckCheck size={15} />Mark completed</button>}
        </div>
      </article>;
    })}</div> : <EmptyState icon={Inbox} title={items.length ? 'No requests match these filters' : student ? 'You have not submitted any requests' : 'No requests are routed to you'} action={items.length ? <button type="button" className="button button-outline small" onClick={() => { setQuery(''); setBucket('All'); setType('All types'); }}>Clear filters</button> : null}>
      {items.length ? 'Try a different status, type or search term.' : student ? 'Use New request to raise one with your tutor or the department.' : 'New requests appear here as soon as they reach your role.'}
    </EmptyState>}

    <div className="data-note"><ShieldCheck size={14} /> {student ? 'The assigned reviewer controls the workflow state. You can provide information, attach a document or withdraw while a request is open.' : 'Only records routed to your role and scope appear here. Every decision is written to the audit trail.'}</div>
  </div>;
}

const splitWhen = value => String(value || '').split(' · ').map(part => part.trim()).filter(Boolean);

export function MeetingsWorkspace({ role, onAction, onRequestMeeting }) {
  const [revision, setRevision] = useState(0);
  const [outcomes, setOutcomes] = useState({});
  const [query, setQuery] = useState('');
  const [state, setState] = useState('All');
  const [layout, setLayout] = useState('grid');
  const records = workflowService.listMeetings(role);
  const student = role === 'Student';
  const refresh = message => { setRevision(revision + 1); onAction(message); };
  const attempt = (run, message, fallback) => { try { run(); refresh(message); } catch (error) { onAction(error instanceof Error ? error.message : fallback); } };
  const states = ['All', ...new Set(records.map(meeting => meeting.status))].map(label => ({ label, count: label === 'All' ? records.length : records.filter(meeting => meeting.status === label).length }));
  const needle = query.trim().toLowerCase();
  const visible = records.filter(meeting => (state === 'All' || meeting.status === state) && (!needle || `${meeting.id} ${meeting.title} ${meeting.studentName || ''} ${meeting.purpose || ''} ${meeting.meta || ''}`.toLowerCase().includes(needle)));
  const count = status => records.filter(meeting => meeting.status === status).length;

  return <div className="kit-workspace">
    {student && <section className="queue-hero">
      <span className="queue-hero-icon"><CalendarClock size={24} /></span>
      <div><div className="eyebrow">YOUR ASSIGNED TUTOR</div><h2>Book a meeting with {studentAccessService.get('Student', currentStudentId())?.mentor || 'your tutor'}</h2><p>Send a request for a mentoring appointment. You will be notified when it is scheduled.</p></div>
      <button type="button" className="button button-primary" onClick={onRequestMeeting}><Plus size={16} />Book a meeting</button>
    </section>}

    <StatTiles items={[
      { label: student ? 'My meetings' : 'Meetings in scope', value: records.length, hint: student ? 'Requests and appointments' : 'Assigned students and department', icon: CalendarDays, tone: 'blue', active: state === 'All', onClick: () => setState('All') },
      { label: 'Awaiting scheduling', value: count('Requested'), hint: 'Requested, not yet scheduled', icon: Hourglass, tone: 'amber' },
      { label: 'Scheduled', value: count('Scheduled'), hint: 'On the calendar', icon: CalendarClock, tone: 'violet' },
      { label: 'Completed', value: count('Completed'), hint: 'Outcome recorded', icon: CheckCircle2, tone: 'green' }
    ]} />

    <Toolbar>
      <SearchField value={query} onChange={setQuery} placeholder="Search meeting, student or agenda" />
      <Segmented label="Status" value={state} onChange={setState} options={states} />
      <span className="kit-spacer" />
      <LayoutToggle value={layout} onChange={setLayout} />
    </Toolbar>

    {visible.length ? <div className={`kit-cards ${layout}`}>{visible.map(meeting => {
      const [day, time, place] = splitWhen(meeting.date);
      const where = place || splitWhen(meeting.meta).slice(-1)[0];
      const canRecord = !student && meeting.status === 'Scheduled' && authorizationService.can(role, 'meeting.outcome.assigned', { studentId: meeting.studentId, departmentId: 'CSE' });
      return <article className={`kit-card tone-${meeting.status === 'Completed' ? 'green' : meeting.status === 'Requested' ? 'amber' : meeting.status === 'Cancelled' ? 'red' : 'blue'}`} key={meeting.id}>
        <div className="kit-card-head">
          <div className="queue-when"><b>{day || 'To be scheduled'}</b>{time && <small>{time}</small>}</div>
          <div className="kit-card-title"><small>{meeting.id}{meeting.owner ? ` · ${meeting.owner}` : ''}</small><h3>{meeting.title}</h3>{meeting.purpose && <p>Agenda: {meeting.purpose}</p>}</div>
          <StatusPill status={meeting.status} />
        </div>
        <div className="kit-chips">
          {meeting.studentName && <MetaChip icon={UserRound} tone="blue">{meeting.studentName}</MetaChip>}
          {where && <MetaChip icon={MapPin}>{where}</MetaChip>}
          {meeting.followUpDate && <MetaChip icon={CalendarClock} tone="amber">Follow-up {meeting.followUpDate}</MetaChip>}
        </div>
        {meeting.decision && <div className="queue-outcome kit-list-hide"><CheckCircle2 size={17} /><div><b>{meeting.decision}</b>{meeting.action && <p>{meeting.action}</p>}</div></div>}
        {canRecord && <div className="queue-inline kit-list-hide">
          <input placeholder="Outcome and follow-up action" value={outcomes[meeting.id] || ''} onChange={event => setOutcomes({ ...outcomes, [meeting.id]: event.target.value })} />
          <button type="button" className="button button-primary small" disabled={!outcomes[meeting.id]?.trim()} onClick={() => attempt(() => workflowService.recordMeetingOutcome(meeting.id, 'Meeting completed', outcomes[meeting.id], 'Next scheduled review', role), 'Meeting outcome recorded', 'Could not record outcome')}><Check size={15} />Record outcome</button>
        </div>}
        {((student && meeting.status === 'Requested') || (role === 'Tutor' && meeting.status === 'Requested')) && <div className="kit-card-foot"><span className="kit-spacer" />
          {student && <button type="button" className="button button-outline small" onClick={() => attempt(() => workflowService.cancelOwnMeeting(meeting.id, 'Student'), 'Meeting request cancelled', 'Could not cancel meeting')}><X size={15} />Cancel request</button>}
          {role === 'Tutor' && <button type="button" className="button button-primary small" onClick={() => attempt(() => workflowService.scheduleMeetingRequest(meeting.id, 'Tomorrow · 11:00 AM · Faculty lounge', 'Tutor'), 'Meeting scheduled and student notified', 'Could not schedule meeting')}><CalendarClock size={15} />Schedule</button>}
        </div>}
      </article>;
    })}</div> : <EmptyState icon={CalendarDays} title={records.length ? 'No meetings match these filters' : 'No meetings in your scope yet'}>{records.length ? 'Try another status or search term.' : student ? 'Book a meeting with your tutor to get started.' : 'Meetings appear here once they are requested or scheduled.'}</EmptyState>}

    <div className="data-note"><ShieldCheck size={14} /> {student ? 'You can cancel a pending request. Once scheduled, the agenda and follow-up appear here.' : 'Meeting actions follow your assigned student and role scope.'}</div>
  </div>;
}
