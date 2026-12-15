import { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, CalendarClock, Check, CheckCircle2, ChevronRight, CircleHelp, ClipboardCheck, FileText, GraduationCap, Hourglass, LifeBuoy, Radar, ShieldCheck, UserRound, UserRoundCheck, Users, X } from 'lucide-react';
import { students } from '../data/mock';
import CGPAValue from '../components/CGPAValue';
import { dismissSignal, listSignals, transitionSignal } from '../services/signalService';
import { workAssignmentService } from '../services/workAssignmentService';
import { workflowService } from '../services/workflowService';
import { EmptyState, LayoutToggle, MetaChip, SearchField, Segmented, StatTiles, StatusPill, Toolbar, initialsOf } from '../components/WorkspaceKit';
import '../styles/people-workspaces.css';

const classOf = student => String(student.section || '').split(' ').at(-1) || 'A';
const yearOf = student => 2000 + Number(String(student.id).slice(0, 2));
const average = (rows, key) => (rows.length ? rows.reduce((sum, row) => sum + (Number(row[key]) || 0), 0) / rows.length : null);
const toneForStudent = status => (status === 'On track' ? 'green' : status === 'High priority' ? 'red' : status === 'Needs attention' ? 'amber' : 'blue');

/* ------------------------------------------------------------------ Student roster (shared) */

function StudentRoster({ rows, layout, onStudent, onEvidence }) {
  return <div className={`kit-cards people-cards ${layout}`}>{rows.map(student => <article className={`kit-card people-card tone-${toneForStudent(student.status)}`} key={student.id} tabIndex={0} role="button" aria-label={`Open ${student.name}`} onClick={() => onStudent(student)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onStudent(student); } }}>
    <div className="kit-card-head">
      <span className="kit-avatar people-avatar">{student.initials || initialsOf(student.name)}</span>
      <div className="kit-card-title"><small>{student.id} · {student.section} · Sem {student.semester}</small><h3>{student.name}</h3></div>
      <StatusPill status={student.status} />
    </div>
    <div className="people-metrics">
      <div><small>Attendance</small><b className={student.attendance < 75 ? 'low' : ''}>{student.attendance}%</b><i><u className={student.attendance < 75 ? 'low' : ''} style={{ width: `${Math.min(100, student.attendance)}%` }} /></i></div>
      <div><small>CGPA</small><b><CGPAValue value={student.cgpa} /></b></div>
      <div><small>CIA</small><b>{student.cia}%</b></div>
      <div><small>Arrears</small><b className={student.arrears > 0 ? 'low' : ''}>{student.arrears}</b></div>
    </div>
    <div className="kit-card-foot">
      <MetaChip icon={UserRound}>{student.mentor || 'No mentor'}</MetaChip>
      <span className="kit-spacer" />
      <button type="button" className="icon-btn" title="View evidence" aria-label={`Evidence for ${student.name}`} onClick={event => { event.stopPropagation(); onEvidence(student.id); }}><CircleHelp size={16} /></button>
      <span className="people-open">Open 360 <ChevronRight size={15} /></span>
    </div>
  </article>)}</div>;
}

function DirectoryView({ data, onStudent, onEvidence, cohorts }) {
  const years = useMemo(() => [...new Set(data.map(yearOf))].sort((a, b) => b - a), [data]);
  const [year, setYear] = useState('All');
  const [group, setGroup] = useState('All');
  const [status, setStatus] = useState('All');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('name');
  const [layout, setLayout] = useState('grid');
  const inYear = data.filter(student => year === 'All' || yearOf(student) === Number(year));
  const classes = [...new Set(inYear.map(classOf))].sort();
  const scoped = inYear.filter(student => group === 'All' || classOf(student) === group);
  const needle = query.trim().toLowerCase();
  const order = { name: (a, b) => a.name.localeCompare(b.name), attendance: (a, b) => a.attendance - b.attendance, cgpa: (a, b) => b.cgpa - a.cgpa, risk: (a, b) => (b.arrears - a.arrears) || (a.attendance - b.attendance) };
  const rows = scoped.filter(student => (status === 'All' || student.status === status) && (!needle || `${student.name} ${student.id} ${student.program || ''} ${student.mentor || ''}`.toLowerCase().includes(needle))).sort(order[sort]);
  const flagged = scoped.filter(student => student.status !== 'On track').length;
  const meanAttendance = average(scoped, 'attendance');
  const meanCgpa = average(scoped, 'cgpa');
  const statuses = ['All', ...['On track', 'Needs attention', 'High priority', 'In progress'].filter(name => scoped.some(student => student.status === name))];

  return <div className="kit-workspace">
    <StatTiles items={[
      { label: 'Students in view', value: scoped.length, hint: `${classes.length} class${classes.length === 1 ? '' : 'es'}${year === 'All' ? '' : ` · ${year} cohort`}`, icon: Users, tone: 'blue', active: status === 'All', onClick: () => setStatus('All') },
      { label: 'Attention flags', value: flagged, hint: 'Not on track', icon: AlertTriangle, tone: 'amber', active: status === 'Needs attention', onClick: () => setStatus(status === 'Needs attention' ? 'All' : 'Needs attention') },
      { label: 'Mean attendance', value: meanAttendance == null ? '—' : `${meanAttendance.toFixed(1)}%`, hint: '75% review threshold', icon: UserRoundCheck, tone: meanAttendance != null && meanAttendance < 75 ? 'red' : 'green' },
      { label: 'Mean CGPA', value: meanCgpa == null ? '—' : meanCgpa.toFixed(2), hint: `${scoped.reduce((sum, student) => sum + (student.arrears || 0), 0)} active arrears`, icon: GraduationCap, tone: 'violet' }
    ]} />
    <Toolbar>
      <SearchField value={query} onChange={setQuery} placeholder="Search name, register ID or mentor" />
      {cohorts && years.length > 1 && <Segmented label="Cohort" value={year} onChange={value => { setYear(value); setGroup('All'); }} options={[{ label: 'All', value: 'All', count: data.length }, ...years.map(value => ({ label: String(value), value: String(value), count: data.filter(student => yearOf(student) === value).length }))]} />}
      {classes.length > 1 && <Segmented label="Class" value={group} onChange={setGroup} options={[{ label: 'All classes', value: 'All' }, ...classes.map(letter => ({ label: `Class ${letter}`, value: letter, count: inYear.filter(student => classOf(student) === letter).length }))]} />}
      <span className="kit-spacer" />
      <select aria-label="Status" value={status} onChange={event => setStatus(event.target.value)}>{statuses.map(name => <option key={name} value={name}>{name === 'All' ? 'All statuses' : name}</option>)}</select>
      <select aria-label="Sort" value={sort} onChange={event => setSort(event.target.value)}><option value="name">Sort: name</option><option value="risk">Sort: needs attention first</option><option value="attendance">Sort: lowest attendance</option><option value="cgpa">Sort: highest CGPA</option></select>
      <LayoutToggle value={layout} onChange={setLayout} />
    </Toolbar>
    <div className="kit-count">{rows.length} of {data.length} students shown</div>
    {rows.length ? <StudentRoster rows={rows} layout={layout} onStudent={onStudent} onEvidence={onEvidence} />
      : <EmptyState icon={Users} title={data.length ? 'No students match these filters' : 'No student records yet'} action={data.length ? <button type="button" className="button button-outline small" onClick={() => { setQuery(''); setStatus('All'); setGroup('All'); setYear('All'); }}>Clear filters</button> : null}>{data.length ? 'Try another class, status or search term.' : 'Load the demo cohort from the Command Centre, import records, or use New student.'}</EmptyState>}
    <div className="data-note"><ShieldCheck size={14} /> Only students inside your role and assignment scope are listed.</div>
  </div>;
}

export function StudentDirectory(props) { return <DirectoryView {...props} />; }
export function HodCohortDirectory(props) { return <DirectoryView {...props} cohorts />; }

/* ------------------------------------------------------------------ Cases and signals */

export function SignalsPanel({ role, onAction }) {
  const [signals, setSignals] = useState(() => listSignals(role));
  const [expanded, setExpanded] = useState(false);
  const active = signals.filter(signal => !['dismissed', 'resolved'].includes(signal.status));
  const update = (signal, run, message, fallback) => { try { const next = run(); setSignals(signals.map(item => item.id === signal.id ? next : item)); onAction(message); } catch (error) { onAction(error instanceof Error ? error.message : fallback); } };
  if (!signals.length) return null;
  const shown = expanded ? active : active.slice(0, 3);
  return <section className="panel people-signals">
    <div className="panel-head"><div><div className="eyebrow">SIGNAL ENGINE · RULE-BASED</div><h2>Signals needing a human review</h2><p>{active.length} active in your scope. Each shows the rule that raised it; a person decides what happens next.</p></div>{active.length > 3 && <button type="button" className="text-action" onClick={() => setExpanded(!expanded)}>{expanded ? 'Show fewer' : `Show all ${active.length}`}</button>}</div>
    {shown.length ? <div className="people-signal-grid">{shown.map(signal => <article className={`people-signal sev-${signal.severity}`} key={signal.id}>
      <header><span className={`kit-pill tone-${signal.severity === 'urgent' ? 'red' : signal.severity === 'high' ? 'amber' : 'blue'}`}><i />{signal.severity}</span><small>{signal.freshness}</small>
        <button type="button" className="icon-btn" title="Why was this raised?" aria-label="Why was this raised?" onClick={() => onAction(`${signal.title}: ${signal.evidence[0]?.source} · ${signal.evidence[0]?.value} · ${signal.evidence[0]?.criteria}`)}><CircleHelp size={15} /></button></header>
      <b>{students.find(student => student.id === signal.entityId)?.name || signal.entityId}</b>
      <h3>{signal.title}</h3>
      <p>{signal.summary}</p>
      <div className="kit-chips"><MetaChip icon={UserRound}>{signal.owner || 'Unassigned'}</MetaChip><MetaChip icon={CalendarClock}>{signal.dueDate || 'No due date'}</MetaChip><MetaChip>{String(signal.status).replace('_', ' ')}</MetaChip></div>
      <footer>
        <button type="button" className="button button-outline small" onClick={() => update(signal, () => dismissSignal(signal.id, 'Reviewed in the demonstration workflow', role), 'Signal dismissed with review reason', 'Dismissal failed')}><X size={15} />Dismiss</button>
        <button type="button" className="button button-primary small" onClick={() => update(signal, () => transitionSignal(signal.id, 'assigned', { owner: signal.owner || 'Tutor review' }, role), 'Signal assigned; evidence retained', 'Signal update failed')}><Check size={15} />Assign</button>
      </footer>
    </article>)}</div> : <p className="drawer-note">Every signal in your scope has been reviewed.</p>}
  </section>;
}

function CaseStatus({ role, record, onChange }) {
  const choices = workflowService.caseStatusChoices(role, record);
  if (!choices.length) return null;
  return <select aria-label={`Update status for ${record.id}`} value={record.status} onChange={event => onChange(event.target.value)}>{[record.status, ...choices].filter((value, index, array) => array.indexOf(value) === index).map(value => <option key={value}>{value}</option>)}</select>;
}

export function CasesWorkspace({ role, onEvidence, onAction }) {
  const [query, setQuery] = useState('');
  const [bucket, setBucket] = useState('All');
  const [priority, setPriority] = useState('All priorities');
  const [layout, setLayout] = useState('grid');
  const [revision, setRevision] = useState(0);
  const records = workflowService.listCases(role);
  const closed = item => ['Resolved', 'Closed'].includes(item.status);
  const urgent = item => ['Urgent', 'High'].includes(item.priority);
  const inBucket = (item, name) => name === 'All' || (name === 'Open' ? !closed(item) : name === 'Urgent & high' ? urgent(item) && !closed(item) : closed(item));
  const needle = query.trim().toLowerCase();
  const visible = records.filter(item => inBucket(item, bucket) && (priority === 'All priorities' || item.priority === priority) && (!needle || `${item.id} ${item.student} ${item.type} ${item.owner} ${item.evidence || ''}`.toLowerCase().includes(needle)));
  const change = (id, value) => { try { workflowService.updateCaseStatus(id, value, role); setRevision(revision + 1); onAction(`${id} status recorded`); } catch (error) { onAction(error instanceof Error ? error.message : 'Case update failed'); } };

  return <div className="kit-workspace">
    <SignalsPanel role={role} onAction={onAction} />
    <StatTiles items={[
      { label: 'Open cases', value: records.filter(item => !closed(item)).length, hint: 'In your scope', icon: LifeBuoy, tone: 'blue', active: bucket === 'Open', onClick: () => setBucket(bucket === 'Open' ? 'All' : 'Open') },
      { label: 'Urgent and high', value: records.filter(item => urgent(item) && !closed(item)).length, hint: 'Act on these first', icon: AlertTriangle, tone: 'red', active: bucket === 'Urgent & high', onClick: () => setBucket(bucket === 'Urgent & high' ? 'All' : 'Urgent & high') },
      { label: 'Waiting on student', value: records.filter(item => item.status === 'Awaiting student').length, hint: 'Follow-up needed', icon: Hourglass, tone: 'amber' },
      { label: 'Resolved', value: records.filter(closed).length, hint: 'Closed with an outcome', icon: CheckCircle2, tone: 'green', active: bucket === 'Resolved', onClick: () => setBucket(bucket === 'Resolved' ? 'All' : 'Resolved') }
    ]} />
    <Toolbar>
      <SearchField value={query} onChange={setQuery} placeholder="Search case, student or owner" />
      <Segmented label="Show" value={bucket} onChange={setBucket} options={['All', 'Open', 'Urgent & high', 'Resolved'].map(label => ({ label, count: records.filter(item => inBucket(item, label)).length }))} />
      <span className="kit-spacer" />
      <select aria-label="Priority" value={priority} onChange={event => setPriority(event.target.value)}><option>All priorities</option>{['Urgent', 'High', 'Medium', 'Low'].map(name => <option key={name}>{name}</option>)}</select>
      <LayoutToggle value={layout} onChange={setLayout} />
    </Toolbar>
    {visible.length ? <div className={`kit-cards ${layout}`}>{visible.map(item => <article className={`kit-card tone-${closed(item) ? 'green' : urgent(item) ? 'red' : 'amber'}`} key={item.id}>
      <div className="kit-card-head">
        <span className="kit-avatar people-avatar">{initialsOf(item.student)}</span>
        <div className="kit-card-title"><small>{item.id} · {item.type}</small><h3>{item.student}</h3>{item.evidence && <p>{item.evidence}</p>}</div>
        <StatusPill status={item.status} />
      </div>
      <div className="kit-chips">
        <MetaChip icon={AlertCircle} tone={urgent(item) ? 'red' : 'amber'}>{item.priority} priority</MetaChip>
        <MetaChip icon={UserRound}>{item.owner || 'Unassigned'}</MetaChip>
        <MetaChip icon={CalendarClock}>Due {item.due || 'not set'}</MetaChip>
      </div>
      <div className="kit-card-foot"><span className="kit-spacer" />
        <button type="button" className="button button-quiet small" onClick={() => onEvidence(item.studentId)}><FileText size={15} />Evidence</button>
        <CaseStatus role={role} record={item} onChange={value => change(item.id, value)} />
      </div>
    </article>)}</div> : <EmptyState icon={LifeBuoy} title={records.length ? 'No cases match these filters' : 'No cases in your scope yet'}>{records.length ? 'Try another view, priority or search term.' : 'Use Create case to log a support case for a student.'}</EmptyState>}
    <div className="data-note"><ShieldCheck size={14} /> Role policy gates every status change and records an audit event. The demo policy is not production authorization.</div>
  </div>;
}

export function MyCasesWorkspace({ onAction }) {
  const items = workflowService.listCases('Student');
  return <div className="kit-workspace">
    <StatTiles items={[
      { label: 'My support cases', value: items.length, hint: 'Opened for you', icon: LifeBuoy, tone: 'blue' },
      { label: 'Active', value: items.filter(item => !['Resolved', 'Closed'].includes(item.status)).length, hint: 'Being worked on', icon: Hourglass, tone: 'amber' },
      { label: 'Resolved', value: items.filter(item => ['Resolved', 'Closed'].includes(item.status)).length, hint: 'Closed with an outcome', icon: CheckCircle2, tone: 'green' }
    ]} />
    {items.length ? <div className="kit-cards">{items.map(item => <article className="kit-card" key={item.id}>
      <div className="kit-card-head"><span className="rw-icon people-icon"><LifeBuoy size={19} /></span><div className="kit-card-title"><small>{item.id}</small><h3>{item.type}</h3></div><StatusPill status={item.status} /></div>
      <div className="kit-card-foot"><span className="kit-spacer" /><button type="button" className="button button-outline small" onClick={() => onAction('Contact your tutor for help with this case')}>Contact support</button></div>
    </article>)}</div> : <EmptyState icon={LifeBuoy} title="You have no support cases">If you need help, book a meeting with your tutor or raise a request.</EmptyState>}
    <div className="data-note"><ShieldCheck size={14} /> You can see the status of your own cases. Case notes stay with your assigned support team.</div>
  </div>;
}

/* ------------------------------------------------------------------ Assigned work */

export function AssignedWorkWorkspace({ role, onAction }) {
  const [revision, setRevision] = useState(0);
  const [notes, setNotes] = useState({});
  const [query, setQuery] = useState('');
  const [bucket, setBucket] = useState('All');
  const items = workAssignmentService.list(role);
  const done = task => task.status === 'Completed';
  const needle = query.trim().toLowerCase();
  const visible = items.filter(task => (bucket === 'All' || (bucket === 'Completed' ? done(task) : !done(task))) && (!needle || `${task.id} ${task.title} ${task.instructions}`.toLowerCase().includes(needle)));
  const complete = task => { try { workAssignmentService.complete(task.id, notes[task.id], role); setRevision(revision + 1); onAction('Completion recorded; HOD notification sent'); } catch (error) { onAction(error instanceof Error ? error.message : 'Could not complete assignment'); } };

  return <div className="kit-workspace">
    <StatTiles items={[
      { label: 'Assigned to you', value: items.length, hint: role === 'Student' ? 'Development actions' : 'Department instructions', icon: ClipboardCheck, tone: 'blue', active: bucket === 'All', onClick: () => setBucket('All') },
      { label: 'To do', value: items.filter(task => !done(task)).length, hint: 'Awaiting a completion note', icon: Hourglass, tone: 'amber', active: bucket === 'To do', onClick: () => setBucket(bucket === 'To do' ? 'All' : 'To do') },
      { label: 'Completed', value: items.filter(done).length, hint: 'Reported to the HOD', icon: CheckCircle2, tone: 'green', active: bucket === 'Completed', onClick: () => setBucket(bucket === 'Completed' ? 'All' : 'Completed') }
    ]} />
    {items.length > 0 && <Toolbar>
      <SearchField value={query} onChange={setQuery} placeholder="Search assigned work" />
      <Segmented label="Show" value={bucket} onChange={setBucket} options={['All', 'To do', 'Completed'].map(label => ({ label, count: label === 'All' ? items.length : items.filter(task => (label === 'Completed') === done(task)).length }))} />
    </Toolbar>}
    {visible.length ? <div className="kit-cards">{visible.map(task => <article className={`kit-card tone-${done(task) ? 'green' : 'amber'}`} key={task.id}>
      <div className="kit-card-head"><span className="rw-icon people-icon"><ClipboardCheck size={19} /></span><div className="kit-card-title"><small>{task.id}</small><h3>{task.title}</h3><p>{task.instructions}</p></div><StatusPill status={task.status} /></div>
      <div className="kit-chips"><MetaChip icon={CalendarClock} tone="amber">Due {task.dueDate}</MetaChip><MetaChip>Assigned {new Date(task.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</MetaChip>{(task.evidence || []).map(entry => <MetaChip key={entry} icon={FileText} tone="blue">{entry}</MetaChip>)}</div>
      {task.completionNote && <div className="queue-outcome"><CheckCircle2 size={17} /><div><b>Completion note</b><p>{task.completionNote}</p></div></div>}
      {!done(task) && <div className="queue-inline"><input placeholder="Completion note (required)" value={notes[task.id] || ''} onChange={event => setNotes({ ...notes, [task.id]: event.target.value })} /><button type="button" className="button button-primary small" disabled={!notes[task.id]?.trim()} onClick={() => complete(task)}><Check size={15} />Mark complete</button></div>}
    </article>)}</div> : <EmptyState icon={Radar} title={items.length ? 'Nothing matches these filters' : 'No work has been assigned to you'}>{items.length ? 'Try another view or clear the search.' : 'Instructions from the HOD will appear here with a due date and evidence.'}</EmptyState>}
    <div className="data-note"><ShieldCheck size={14} /> Completing an item records your note and notifies the HOD.</div>
  </div>;
}
