import { useMemo, useState } from 'react';
import { ArrowRight, Award, BookOpen, BriefcaseBusiness, Building2, CalendarClock, Check, CheckCircle2, ChevronRight, FlaskConical, GraduationCap, Hourglass, ShieldCheck, Sparkles, UserRound, Users, X } from 'lucide-react';
import { facultyDirectory, opportunities, students } from '../data/mock';
import { roleAssignmentService } from '../services/roleAssignmentService';
import { labResources, resourceReservationService } from '../services/resourceReservationService';
import { dataStore } from '../services/dataStore';
import { DateBadge, EmptyState, LayoutToggle, MetaChip, SearchField, Segmented, StatTiles, StatusPill, Toolbar, initialsOf } from '../components/WorkspaceKit';
import '../styles/department-workspaces.css';

/* ------------------------------------------------------------------ Faculty directory */

export function FacultyDirectory({ onPage }) {
  const [query, setQuery] = useState('');
  const [show, setShow] = useState('All');
  const [layout, setLayout] = useState('grid');
  const records = useMemo(() => {
    const assignments = roleAssignmentService.list('HOD').filter(item => item.personType === 'Faculty');
    return facultyDirectory.map(person => {
      const own = assignments.filter(item => item.personId === person.id);
      const approved = own.filter(item => item.status === 'Approved');
      return { ...person, courses: person.courses || [], roles: [...new Set([...(person.responsibilities || []), ...approved.map(item => item.assignment)])], pending: own.filter(item => item.status === 'Pending HOD approval'), points: approved.reduce((sum, item) => sum + (item.points || 0), 0), mentees: students.filter(student => student.mentor === person.name).length };
    });
  }, []);
  const needle = query.trim().toLowerCase();
  const visible = records.filter(person => (show === 'All' || (show === 'Mentors' ? person.mentees > 0 : show === 'With responsibilities' ? person.roles.length > 0 : person.pending.length > 0))
    && (!needle || `${person.name} ${person.id} ${person.department} ${person.designation || ''} ${person.courses.join(' ')} ${person.roles.join(' ')} ${[].concat(person.expertise || []).join(' ')}`.toLowerCase().includes(needle)));
  const pending = records.reduce((sum, person) => sum + person.pending.length, 0);

  return <div className="kit-workspace">
    <StatTiles items={[
      { label: 'Faculty members', value: records.length, hint: `${new Set(records.flatMap(person => person.courses)).size} courses taught`, icon: GraduationCap, tone: 'blue', active: show === 'All', onClick: () => setShow('All') },
      { label: 'Mentors', value: records.filter(person => person.mentees > 0).length, hint: `${records.reduce((sum, person) => sum + person.mentees, 0)} students mentored`, icon: Users, tone: 'violet', active: show === 'Mentors', onClick: () => setShow(show === 'Mentors' ? 'All' : 'Mentors') },
      { label: 'Roles awaiting approval', value: pending, hint: pending ? 'Needs an HOD decision' : 'Nothing pending', icon: Hourglass, tone: 'amber', active: show === 'Pending approval', onClick: () => setShow(show === 'Pending approval' ? 'All' : 'Pending approval') },
      { label: 'Approved faculty points', value: records.reduce((sum, person) => sum + person.points, 0), hint: 'From approved responsibilities', icon: Award, tone: 'green' }
    ]} />
    <Toolbar>
      <SearchField value={query} onChange={setQuery} placeholder="Search faculty, course or responsibility" />
      <Segmented label="Show" value={show} onChange={setShow} options={['All', 'Mentors', 'With responsibilities', 'Pending approval'].map(label => ({ label }))} />
      <span className="kit-spacer" />
      <LayoutToggle value={layout} onChange={setLayout} />
    </Toolbar>
    {visible.length ? <div className={`kit-cards dw-faculty ${layout}`}>{visible.map(person => <article className="kit-card dw-clickable" key={person.id} tabIndex={0} role="button" aria-label={`Open ${person.name}`} onClick={() => onPage('Faculty 360')} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onPage('Faculty 360'); } }}>
      <div className="kit-card-head">
        <span className="kit-avatar dw-avatar">{initialsOf(person.name.replace(/^(Dr\.|Prof\.)\s*/, ''))}</span>
        <div className="kit-card-title"><small>{[person.designation, person.department].filter(Boolean).join(' · ')}</small><h3>{person.name}</h3>{person.email && <p className="dw-email">{person.email}</p>}</div>
        {person.pending.length > 0 && <StatusPill status={`${person.pending.length} pending`} />}
      </div>
      <div className="dw-stats"><div><b>{person.courses.length}</b><small>Courses</small></div><div><b>{person.mentees}</b><small>Mentees</small></div><div><b>{person.roles.length}</b><small>Roles</small></div><div><b>{person.points}</b><small>Points</small></div></div>
      <div className="kit-chips kit-list-hide">{person.courses.map(course => <MetaChip key={course} icon={BookOpen}>{course}</MetaChip>)}{person.roles.map(item => <MetaChip key={item} icon={ShieldCheck} tone="blue">{item}</MetaChip>)}{person.pending.map(item => <MetaChip key={item.id} icon={Hourglass} tone="amber">Pending: {item.assignment}</MetaChip>)}{[].concat(person.expertise || []).map(item => <MetaChip key={`expertise-${item}`} icon={Sparkles}>{item}</MetaChip>)}{person.workload && <MetaChip icon={CalendarClock}>{person.workload}</MetaChip>}{[].concat(person.assignments || []).filter(item => typeof item === 'string').map(item => <MetaChip key={`duty-${item}`} icon={Award}>{item}</MetaChip>)}</div>
      <div className="kit-card-foot"><span className="kit-spacer" /><span className="dw-open">Open Faculty 360 <ChevronRight size={15} /></span></div>
    </article>)}</div> : <EmptyState icon={GraduationCap} title={records.length ? 'No faculty match these filters' : 'No faculty records yet'}>{records.length ? 'Try another view or search term.' : 'Use New faculty, load the demo cohort, or import faculty records.'}</EmptyState>}
  </div>;
}

/* ------------------------------------------------------------------ Placement board */

export function PlacementBoard({ onReviewMatches }) {
  const [query, setQuery] = useState('');
  const [skill, setSkill] = useState('All skills');
  const [layout, setLayout] = useState('grid');
  const rows = useMemo(() => opportunities.map(item => {
    const fits = students.map(student => item.skills.filter(wanted => (student.skills || []).some(have => have.toLowerCase() === wanted.toLowerCase())).length / (item.skills.length || 1));
    return { ...item, strong: fits.filter(fit => fit >= .75).length, partial: fits.filter(fit => fit >= .5 && fit < .75).length, applications: dataStore.getApplications().filter(row => row.opportunityId === item.id).length };
  }), []);
  const skills = [...new Set(opportunities.flatMap(item => item.skills))].sort();
  const needle = query.trim().toLowerCase();
  const visible = rows.filter(item => (skill === 'All skills' || item.skills.includes(skill)) && (!needle || `${item.name} ${item.company} ${item.skills.join(' ')}`.toLowerCase().includes(needle)));
  const ready = students.filter(student => student.readiness >= 70).length;

  return <div className="kit-workspace">
    <StatTiles items={[
      { label: 'Open opportunities', value: rows.length, hint: `${new Set(rows.map(item => item.company)).size} organisations`, icon: BriefcaseBusiness, tone: 'blue' },
      { label: 'Placement-ready students', value: ready, hint: `Readiness 70+ of ${students.length} students`, icon: CheckCircle2, tone: 'green' },
      { label: 'Strong-fit matches', value: rows.reduce((sum, item) => sum + item.strong, 0), hint: '75%+ of required skills', icon: Sparkles, tone: 'violet' },
      { label: 'Skills in demand', value: skills.length, hint: 'Across open opportunities', icon: Award, tone: 'amber' }
    ]} />
    <Toolbar>
      <SearchField value={query} onChange={setQuery} placeholder="Search opportunity, organisation or skill" />
      <span className="kit-spacer" />
      <select aria-label="Skill" value={skill} onChange={event => setSkill(event.target.value)}><option>All skills</option>{skills.map(name => <option key={name}>{name}</option>)}</select>
      <LayoutToggle value={layout} onChange={setLayout} />
      <button type="button" className="button button-outline" onClick={() => onReviewMatches('All')}>Review all matches<ArrowRight size={15} /></button>
    </Toolbar>
    {visible.length ? <div className={`kit-cards ${layout}`}>{visible.map(item => <article className="kit-card" key={item.name}>
      <div className="kit-card-head">
        <span className="dw-company">{item.company.slice(0, 1)}</span>
        <div className="kit-card-title"><small>{item.company}</small><h3>{item.name}</h3></div>
        <StatusPill status="Open" />
      </div>
      <div className="kit-chips">{item.skills.map(name => <MetaChip key={name}>{name}</MetaChip>)}<MetaChip icon={CalendarClock} tone="amber">Apply by {item.deadline}</MetaChip></div>
      {item.eligibility && <p className="dw-eligibility kit-list-hide"><b>Eligibility</b> {item.eligibility}</p>}
      <div className="dw-stats kit-list-hide"><div><b>{item.eligible ?? '—'}</b><small>Eligible</small></div><div><b>{item.applications}</b><small>Applications</small></div><div><b>{item.strong}</b><small>Strong fit</small></div><div><b>{item.partial}</b><small>Partial fit</small></div></div>
      <div className="kit-card-foot"><span className="kit-spacer" /><button type="button" className="button button-primary small" onClick={() => onReviewMatches(item.name)}>Review matches<ArrowRight size={15} /></button></div>
    </article>)}</div> : <EmptyState icon={BriefcaseBusiness} title={rows.length ? 'No opportunities match these filters' : 'No placement opportunities yet'}>{rows.length ? 'Try another skill or search term.' : 'Use New opportunity to publish an internship, competition or job opening.'}</EmptyState>}
    <div className="data-note"><ShieldCheck size={14} /> Fit is counted from recorded skills. It is a prompt for human review, not a selection.</div>
  </div>;
}

/* ------------------------------------------------------------------ Department resources */

export function DepartmentResourcesWorkspace({ role, onAction }) {
  const [records, setRecords] = useState(() => resourceReservationService.list(role));
  const [notes, setNotes] = useState({});
  const [tab, setTab] = useState(role === 'HOD' ? 'Requests' : 'Spaces');
  const [query, setQuery] = useState('');
  const decide = (item, decision) => { try { resourceReservationService.decide(item.id, decision, notes[item.id]?.trim() || `${decision} by HOD.`, 'HOD'); setRecords(resourceReservationService.list('HOD')); onAction(`${item.id} ${decision.toLowerCase()}`); } catch (error) { onAction(error instanceof Error ? error.message : 'Decision failed'); } };
  const waiting = records.filter(item => item.status === 'Requested');
  const needle = query.trim().toLowerCase();
  const spaces = labResources.filter(item => !needle || `${item.name} ${item.owner} ${item.features}`.toLowerCase().includes(needle));
  const requests = records.filter(item => !needle || `${item.id} ${item.resourceName} ${item.studentName} ${item.purpose}`.toLowerCase().includes(needle));

  return <div className="kit-workspace">
    <StatTiles items={[
      { label: 'Rooms and labs', value: labResources.length, hint: `${labResources.reduce((sum, item) => sum + (item.seats || 0), 0)} seats in total`, icon: Building2, tone: 'blue', active: tab === 'Spaces', onClick: () => setTab('Spaces') },
      { label: 'Available now', value: labResources.filter(item => item.available).length, hint: 'Not reserved', icon: CheckCircle2, tone: 'green' },
      ...(role === 'HOD' ? [{ label: 'Requests awaiting decision', value: waiting.length, hint: waiting.length ? 'Needs your review' : 'Queue is clear', icon: Hourglass, tone: 'amber', active: tab === 'Requests', onClick: () => setTab('Requests') }] : [])
    ]} />
    <Toolbar>
      <SearchField value={query} onChange={setQuery} placeholder={tab === 'Spaces' ? 'Search rooms, labs or equipment' : 'Search requests or students'} />
      {role === 'HOD' && <Segmented label="View" value={tab} onChange={setTab} options={[{ label: 'Requests', count: records.length }, { label: 'Spaces', count: labResources.length }]} />}
    </Toolbar>
    {tab === 'Spaces' && (spaces.length ? <div className="kit-cards dw-spaces">{spaces.map(item => <article className={`kit-card tone-${item.available ? 'green' : 'amber'}`} key={item.id}>
      <div className="kit-card-head"><span className="dw-icon"><FlaskConical size={19} /></span><div className="kit-card-title"><small>{item.owner}</small><h3>{item.name}</h3><p>{item.features}</p></div><StatusPill status={item.available ? 'Available' : 'Reserved'} /></div>
      <div className="kit-chips"><MetaChip icon={Users} tone="blue">{item.seats} seats</MetaChip></div>
    </article>)}</div> : <EmptyState icon={Building2} title="No spaces match this search">Clear the search to see every room and lab.</EmptyState>)}
    {tab === 'Requests' && (requests.length ? <div className="kit-cards">{requests.map(item => <article className={`kit-card tone-${item.status === 'Approved' ? 'green' : item.status === 'Rejected' ? 'red' : 'amber'}`} key={item.id}>
      <div className="kit-card-head"><DateBadge date={item.date} tone={item.status === 'Approved' ? 'green' : item.status === 'Rejected' ? 'red' : 'amber'} /><div className="kit-card-title"><small>{item.id} · {item.slot}</small><h3>{item.resourceName}</h3><p>{item.purpose}</p></div><StatusPill status={item.status === 'Requested' ? 'Awaiting decision' : item.status} /></div>
      <div className="kit-chips"><MetaChip icon={UserRound} tone="blue">{item.studentName} · {item.studentId}</MetaChip></div>
      {item.decisionNote && <div className="queue-outcome"><CheckCircle2 size={17} /><div><b>Decision note</b><p>{item.decisionNote}</p></div></div>}
      {item.status === 'Requested' && <><input className="queue-note" aria-label={`Decision rationale for ${item.id}`} value={notes[item.id] || ''} onChange={event => setNotes({ ...notes, [item.id]: event.target.value })} placeholder="Decision rationale (optional)" />
        <div className="kit-card-foot"><span className="kit-spacer" /><button type="button" className="button button-outline small" onClick={() => decide(item, 'Rejected')}><X size={15} />Reject</button><button type="button" className="button button-primary small" onClick={() => decide(item, 'Approved')}><Check size={15} />Approve</button></div></>}
    </article>)}</div> : <EmptyState icon={FlaskConical} title={records.length ? 'No requests match this search' : 'No lab requests yet'}>{records.length ? 'Clear the search to see every request.' : 'Student lab reservations will appear here for a decision.'}</EmptyState>)}
    <div className="data-note"><ShieldCheck size={14} /> Availability reflects demo reservations only and does not query a live timetable.</div>
  </div>;
}
