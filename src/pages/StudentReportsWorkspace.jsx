import { Fragment, useMemo, useState } from 'react';
import { Award, BookOpen, CalendarDays, ChevronDown, ChevronRight, Download, FileText, Layers, Pencil, Plus, Rocket, Trash2, Trophy, Users, X } from 'lucide-react';
import { dataStore } from '../services/dataStore';
import { authorizationService } from '../services/authorizationService';
import { roleAssignmentService } from '../services/roleAssignmentService';
import { ALL_CATEGORIES, CLASSIFICATIONS, METRICS, OPERATORS, WIN_RESULTS, buildProfiles, describeRules, eventSummary, matchesRules, metricLabel, studentGroups } from '../services/studentInsightService';
import { downloadCsv, downloadPdf } from '../services/tableExport';
import { EmptyState, SearchField, Segmented, StatTiles, Toolbar } from '../components/WorkspaceKit';
import '../styles/student-reports.css';

const TABLE_METRICS = [
  ['events', 'Events'], ['hackathons', 'Hackathons'], ['contests', 'Contests'], ['papers', 'Papers'], ['wins', 'Prizes'],
  ['certifications', 'Certs'], ['internships', 'Internships'], ['leadership', 'Leadership'], ['readiness', 'Readiness'],
];

/** Columns used by the student CSV and PDF downloads. */
const studentColumns = () => [
  { label: 'Register no.', value: p => p.student.id, width: 20 },
  { label: 'Name', value: p => p.student.name, width: 34 },
  { label: 'Section', value: p => p.student.section, width: 16 },
  { label: 'Sem', value: p => p.student.semester, width: 9 },
  { label: 'Events', value: p => p.metrics.events, width: 12 },
  { label: 'Hackathons', value: p => p.metrics.hackathons, width: 16 },
  { label: 'Contests', value: p => p.metrics.contests, width: 13 },
  { label: 'Papers', value: p => p.metrics.papers, width: 12 },
  { label: 'Prizes', value: p => p.metrics.wins, width: 11 },
  { label: 'Certs', value: p => p.metrics.certifications, width: 10 },
  { label: 'Readiness %', value: p => p.metrics.readiness, width: 15 },
  ...CLASSIFICATIONS.map(item => ({ label: item.short, value: p => p.groups[item.id].label })),
];

export default function StudentReportsWorkspace({ role, session, onStudent, onAction }) {
  const actor = { id: session?.id || `demo:${role}`, name: session?.name || role, role };
  const [tab, setTab] = useState('classify');
  const [section, setSection] = useState('All');
  const [semester, setSemester] = useState('All');
  const [query, setQuery] = useState('');

  // Records in this person's scope (HOD: department; tutor: mentees; faculty: their classes).
  const data = useMemo(() => {
    const students = authorizationService.scopeStudents(role, dataStore.getStudents());
    let roles = [];
    try { roles = roleAssignmentService.list('HOD'); } catch { roles = []; }
    const entries = dataStore.getAchievements();
    return { students, entries, profiles: buildProfiles(students, entries, dataStore.getApplications?.() || [], roles) };
  }, [role]);

  const sections = [...new Set(data.students.map(s => s.section).filter(Boolean))].sort();
  const semesters = [...new Set(data.students.map(s => s.semester).filter(Boolean))].sort((a, b) => a - b);
  const inFilter = p => (section === 'All' || p.student.section === section) && (semester === 'All' || String(p.student.semester) === semester) && (!query || `${p.student.name} ${p.student.id}`.toLowerCase().includes(query.toLowerCase()));
  const profiles = data.profiles.filter(inFilter);
  const ids = new Set(profiles.map(p => p.student.id));
  const entries = data.entries.filter(row => ids.has(row.studentId));
  const scopeText = [section === 'All' ? 'All sections' : section, semester === 'All' ? 'all semesters' : `semester ${semester}`, query && `matching "${query}"`].filter(Boolean).join(' · ');
  const run = async (label, work) => { try { await work(); onAction(`${label} downloaded`); } catch (error) { onAction(error instanceof Error ? error.message : 'Download failed'); } };

  if (!data.students.length) return <EmptyState icon={Users} title="No students in your scope yet">Import the data collection workbook (Data Import & Quality) to classify students.</EmptyState>;

  return <div className="reports-workspace">
    <StatTiles items={[
      { label: 'Students in view', value: profiles.length, icon: Users, hint: scopeText },
      { label: 'Activities recorded', value: entries.length, icon: CalendarDays, tone: 'violet', hint: `${new Set(entries.map(row => row.activity)).size} different events and records` },
      { label: 'Took part in hackathons', value: profiles.filter(p => p.metrics.hackathons > 0).length, icon: Rocket, tone: 'blue' },
      { label: 'Presented papers', value: profiles.filter(p => p.metrics.papers > 0).length, icon: BookOpen, tone: 'amber' },
      { label: 'Won a prize', value: profiles.filter(p => p.metrics.wins > 0).length, icon: Trophy, tone: 'green' },
    ]} />
    <Toolbar>
      <Segmented label="Report" value={tab} onChange={setTab} options={[{ label: 'Classify students', value: 'classify' }, { label: 'Events & participation', value: 'events' }, { label: 'Saved groups', value: 'groups', count: studentGroups.list().length }]} />
      <div className="reports-filters">
        {sections.length > 1 && <label className="reports-select"><span>Section</span><select value={section} onChange={e => setSection(e.target.value)}><option>All</option>{sections.map(s => <option key={s}>{s}</option>)}</select></label>}
        {semesters.length > 1 && <label className="reports-select"><span>Semester</span><select value={semester} onChange={e => setSemester(e.target.value)}><option>All</option>{semesters.map(s => <option key={s} value={String(s)}>{s}</option>)}</select></label>}
        <SearchField value={query} onChange={setQuery} placeholder="Search name or register no." />
      </div>
    </Toolbar>
    {tab === 'classify' && <ClassifyPanel profiles={profiles} scopeText={scopeText} onStudent={onStudent} run={run} />}
    {tab === 'events' && <EventsPanel entries={entries} profiles={profiles} scopeText={scopeText} onStudent={onStudent} run={run} />}
    {tab === 'groups' && <GroupsPanel actor={actor} profiles={profiles} scopeText={scopeText} onStudent={onStudent} run={run} onAction={onAction} />}
  </div>;
}

/* ------------------------------------------------------------------ classify */

function ClassifyPanel({ profiles, scopeText, onStudent, run }) {
  const [classificationId, setClassificationId] = useState(CLASSIFICATIONS[0].id);
  const [groupId, setGroupId] = useState('');
  const classification = CLASSIFICATIONS.find(item => item.id === classificationId);
  const group = classification.groups.find(item => item.id === groupId);
  const shown = group ? profiles.filter(p => p.groups[classification.id].id === group.id) : profiles;
  const title = group ? `${classification.title} - ${group.label}` : 'Student classification';
  const choose = id => { setClassificationId(id); setGroupId(''); };

  return <>
    <section className="panel reports-panel">
      <div className="reports-panel-head">
        <div><div className="eyebrow">CLASSIFY BY</div><h2>{classification.title}</h2><p>{classification.description}</p></div>
        <Segmented label="Classification" value={classificationId} onChange={choose} options={CLASSIFICATIONS.map(item => ({ label: item.short, value: item.id }))} />
      </div>
      <div className="reports-groups">{classification.groups.map(item => {
        const members = profiles.filter(p => p.groups[classification.id].id === item.id);
        const share = profiles.length ? Math.round((members.length / profiles.length) * 100) : 0;
        return <article key={item.id} className={`reports-group tone-${item.tone} ${groupId === item.id ? 'selected' : ''}`}>
          <button type="button" className="reports-group-main" onClick={() => setGroupId(groupId === item.id ? '' : item.id)} aria-pressed={groupId === item.id}>
            <span className="reports-group-label">{item.label}</span>
            <b>{members.length}<small> / {profiles.length}</small></b>
            <i className="reports-bar"><u style={{ width: `${share}%` }} /></i>
            <em>{item.rule}</em>
          </button>
          <button type="button" className="reports-mini" title={`Download ${item.label} (CSV)`} disabled={!members.length} onClick={() => run(`${item.label} list`, () => downloadCsv(`${classification.title} ${item.label}`, studentColumns(), members))}><Download size={14} /> CSV</button>
        </article>;
      })}</div>
    </section>
    <StudentTable title={title} profiles={shown} highlight={classification} scopeText={scopeText} onStudent={onStudent} run={run} clear={group ? () => setGroupId('') : null} />
  </>;
}

function StudentTable({ title, profiles, highlight, scopeText, onStudent, run, clear }) {
  const [sort, setSort] = useState({ key: 'events', dir: -1 });
  const sorted = [...profiles].sort((a, b) => {
    const value = p => (sort.key === 'name' ? p.student.name : p.metrics[sort.key]);
    const x = value(a), y = value(b);
    return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sort.dir || a.student.name.localeCompare(b.student.name);
  });
  const header = (key, label) => <th key={key} aria-sort={sort.key === key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
    <button type="button" onClick={() => setSort(current => ({ key, dir: current.key === key ? -current.dir : key === 'name' ? 1 : -1 }))}>{label}{sort.key === key ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}</button>
  </th>;
  return <section className="panel reports-panel">
    <div className="reports-panel-head">
      <div><div className="eyebrow">STUDENTS</div><h2>{title} <span className="reports-count">{profiles.length}</span></h2><p>{scopeText}. Select a column to sort; select a student to open their profile.</p></div>
      <div className="reports-actions">
        {clear && <button type="button" className="button button-outline" onClick={clear}><X size={15} /> Show everyone</button>}
        <button type="button" className="button button-outline" disabled={!profiles.length} onClick={() => run('Student report CSV', () => downloadCsv(title, studentColumns(), sorted))}><Download size={15} /> CSV</button>
        <button type="button" className="button button-primary" disabled={!profiles.length} onClick={() => run('Student report PDF', () => downloadPdf({ title, subtitle: scopeText, columns: studentColumns(), rows: sorted, notes: ['Prizes = winner, runner-up, third place or best paper. Groups follow the rules shown on the Classify students tab.'] }))}><FileText size={15} /> PDF</button>
      </div>
    </div>
    {profiles.length ? <div className="reports-table-wrap"><table className="reports-table">
      <thead><tr>{header('name', 'Student')}{TABLE_METRICS.map(([key, label]) => header(key, label))}<th>{highlight ? highlight.short : 'Group'}</th></tr></thead>
      <tbody>{sorted.map(p => <tr key={p.student.id} onClick={() => onStudent(p.student)} tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') onStudent(p.student); }}>
        <td><b>{p.student.name}</b><small>{p.student.id} · {p.student.section} · Sem {p.student.semester}</small></td>
        {TABLE_METRICS.map(([key]) => <td key={key} className={`num ${p.metrics[key] ? '' : 'zero'}`}>{key === 'readiness' ? `${p.metrics[key]}%` : p.metrics[key]}</td>)}
        <td>{highlight && <span className={`reports-tag tone-${p.groups[highlight.id].tone}`}>{p.groups[highlight.id].label}</span>}</td>
      </tr>)}</tbody>
    </table></div> : <EmptyState icon={Users} title="No students in this group">Choose another group, or change the filters.</EmptyState>}
  </section>;
}

/* ------------------------------------------------------------------ events */

function EventsPanel({ entries, profiles, scopeText, onStudent, run }) {
  const [category, setCategory] = useState('Hackathon');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [open, setOpen] = useState('');
  const studentsById = new Map(profiles.map(p => [p.student.id, p.student]));
  const inRange = row => (!from || row.date >= from) && (!to || row.date <= to);
  const filtered = entries.filter(row => (category === 'All' || row.category === category) && inRange(row));
  const events = eventSummary(filtered, studentsById).sort((a, b) => b.count - a.count || b.date.localeCompare(a.date));
  const people = new Set(filtered.map(row => row.studentId)).size;
  const counts = Object.fromEntries(ALL_CATEGORIES.map(name => [name, new Set(entries.filter(row => row.category === name && inRange(row)).map(row => row.studentId)).size]));
  const label = category === 'All' ? 'All activities' : category;
  const title = `${label} participation`;
  const range = [from && `from ${from}`, to && `to ${to}`].filter(Boolean).join(' ');
  const eventColumns = [
    { label: 'Event / record', value: e => e.activity, width: 70 }, { label: 'Category', value: e => e.category, width: 30 }, { label: 'Level', value: e => e.level, width: 24 },
    { label: 'Date', value: e => e.dates.join(', '), width: 34 }, { label: 'Students', value: e => e.count, width: 18 }, { label: 'Prizes', value: e => e.winners, width: 16 }, { label: 'Finalists', value: e => e.finalists, width: 18 }, { label: 'Organiser', value: e => e.organiser },
  ];
  const participantColumns = [
    { label: 'Event / record', value: r => r.activity, width: 58 }, { label: 'Category', value: r => r.category, width: 28 }, { label: 'Date', value: r => r.date, width: 20 },
    { label: 'Register no.', value: r => r.studentId, width: 22 }, { label: 'Name', value: r => studentsById.get(r.studentId)?.name || '', width: 36 }, { label: 'Section', value: r => studentsById.get(r.studentId)?.section || '', width: 18 },
    { label: 'Result', value: r => r.result, width: 22 }, { label: 'Role', value: r => r.role, width: 24 }, { label: 'Level', value: r => r.level },
  ];
  const participantRows = [...filtered].sort((a, b) => a.activity.localeCompare(b.activity) || a.date.localeCompare(b.date));

  return <section className="panel reports-panel">
    <div className="reports-panel-head">
      <div><div className="eyebrow">WHO TOOK PART</div><h2>{title}</h2><p>{people} student{people === 1 ? '' : 's'} across {events.length} event{events.length === 1 ? '' : 's'} · {scopeText}{range ? ` · ${range}` : ''}.</p></div>
      <div className="reports-actions">
        <button type="button" className="button button-outline" disabled={!events.length} onClick={() => run('Event summary CSV', () => downloadCsv(`${title} summary`, eventColumns, events))}><Download size={15} /> Summary CSV</button>
        <button type="button" className="button button-outline" disabled={!filtered.length} onClick={() => run('Participant list CSV', () => downloadCsv(`${title} participants`, participantColumns, participantRows))}><Download size={15} /> Participants CSV</button>
        <button type="button" className="button button-primary" disabled={!events.length} onClick={() => run('Event report PDF', () => downloadPdf({ title, subtitle: `${scopeText}${range ? ` - ${range}` : ''}`, columns: participantColumns, rows: participantRows, notes: [`${people} students across ${events.length} events. Prizes = ${WIN_RESULTS.join(', ').toLowerCase()}.`] }))}><FileText size={15} /> PDF</button>
      </div>
    </div>
    <div className="reports-event-filters">
      <div className="reports-chips" role="tablist" aria-label="Category">
        {['All', ...ALL_CATEGORIES].map(name => <button key={name} type="button" role="tab" aria-selected={category === name} className={category === name ? 'selected' : ''} onClick={() => { setCategory(name); setOpen(''); }}>{name}{name !== 'All' && <i>{counts[name]}</i>}</button>)}
      </div>
      <div className="reports-dates"><label>From <input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label><label>To <input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>{(from || to) && <button type="button" className="text-action" onClick={() => { setFrom(''); setTo(''); }}>Clear dates</button>}</div>
    </div>
    {events.length ? <div className="reports-table-wrap"><table className="reports-table events">
      <thead><tr><th>Event / record</th><th>Category</th><th>Level</th><th>Date</th><th className="num">Students</th><th className="num">Prizes</th><th className="num">Finalists</th></tr></thead>
      <tbody>{events.map(event => <Fragment key={event.key}>
        <tr className="expandable" onClick={() => setOpen(open === event.key ? '' : event.key)} aria-expanded={open === event.key} tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') setOpen(open === event.key ? '' : event.key); }}>
          <td><span className="reports-expander">{open === event.key ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</span><b>{event.activity}</b><small>{event.organiser}</small></td>
          <td>{event.category}</td><td>{event.level}</td><td>{event.dates.join(', ')}</td>
          <td className="num"><b>{event.count}</b></td><td className={`num ${event.winners ? '' : 'zero'}`}>{event.winners}</td><td className={`num ${event.finalists ? '' : 'zero'}`}>{event.finalists}</td>
        </tr>
        {open === event.key && <tr className="reports-detail"><td colSpan={7}><div className="reports-people">{[...event.participants].sort((a, b) => (WIN_RESULTS.includes(b.result) - WIN_RESULTS.includes(a.result)) || a.student.name.localeCompare(b.student.name)).map(row => <button type="button" key={row.id || `${row.studentId}${row.date}`} onClick={() => onStudent(row.student)}>
          <b>{row.student.name}</b><small>{row.studentId} · {row.student.section}{row.role ? ` · ${row.role}` : ''}</small>
          <span className={`reports-tag ${WIN_RESULTS.includes(row.result) ? 'tone-green' : ['Finalist', 'Top 10', 'Shortlisted'].includes(row.result) ? 'tone-blue' : 'tone-muted'}`}>{row.result}</span>
        </button>)}</div></td></tr>}
      </Fragment>)}</tbody>
    </table></div> : <EmptyState icon={CalendarDays} title="Nothing recorded for this selection">Choose another category or date range.</EmptyState>}
  </section>;
}

/* ------------------------------------------------------------------ saved groups */

const blankRule = () => ({ metric: 'hackathons', op: 'gte', value: 1 });

function GroupsPanel({ actor, profiles, scopeText, onStudent, run, onAction }) {
  const [groups, setGroups] = useState(() => studentGroups.list());
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState('');
  const membersOf = group => profiles.filter(p => matchesRules(p.metrics, group.rules));
  const canEdit = group => group.ownerId === actor.id || actor.role === 'HOD';
  const save = () => {
    try { studentGroups.save(editing, actor); setGroups(studentGroups.list()); setEditing(null); onAction(`Group "${editing.name}" saved and shared with the department`); }
    catch (error) { onAction(error.message); }
  };
  const remove = group => {
    if (!window.confirm(`Delete the group "${group.name}"? Everyone in the department loses it.`)) return;
    try { studentGroups.remove(group.id, actor); setGroups(studentGroups.list()); if (viewing === group.id) setViewing(''); onAction(`Group "${group.name}" deleted`); }
    catch (error) { onAction(error.message); }
  };
  const viewed = groups.find(group => group.id === viewing);
  const preview = editing ? profiles.filter(p => matchesRules(p.metrics, editing.rules.filter(rule => rule.value !== ''))).length : 0;

  return <>
    <section className="panel reports-panel">
      <div className="reports-panel-head">
        <div><div className="eyebrow">YOUR OWN CATEGORIES</div><h2>Saved groups</h2><p>Build a group from rules, for example "2 or more hackathons and readiness at least 75". Groups are shared with the department and update as records change.</p></div>
        {!editing && <button type="button" className="button button-primary" onClick={() => setEditing({ name: '', description: '', rules: [blankRule()] })}><Plus size={15} /> New group</button>}
      </div>
      {editing && <div className="reports-editor">
        <div className="reports-editor-row">
          <label>Group name<input value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} placeholder="e.g. Hackathon finalists for the coding club" maxLength={80} /></label>
          <label>Purpose (optional)<input value={editing.description} onChange={e => setEditing({ ...editing, description: e.target.value })} placeholder="Why this group, what you will do with it" maxLength={160} /></label>
        </div>
        <div className="reports-rules">{editing.rules.map((rule, index) => <div className="reports-rule" key={index}>
          <span>{index === 0 ? 'Students with' : 'and'}</span>
          <select value={rule.metric} onChange={e => setEditing({ ...editing, rules: editing.rules.map((r, i) => (i === index ? { ...r, metric: e.target.value } : r)) })}>{METRICS.map(metric => <option key={metric.id} value={metric.id} title={metric.hint || ''}>{metric.label}</option>)}</select>
          <select value={rule.op} onChange={e => setEditing({ ...editing, rules: editing.rules.map((r, i) => (i === index ? { ...r, op: e.target.value } : r)) })}>{OPERATORS.map(op => <option key={op.id} value={op.id}>{op.label}</option>)}</select>
          <input type="number" step="any" value={rule.value} onChange={e => setEditing({ ...editing, rules: editing.rules.map((r, i) => (i === index ? { ...r, value: e.target.value } : r)) })} aria-label={`Value for ${metricLabel(rule.metric)}`} />
          {editing.rules.length > 1 && <button type="button" className="icon-btn" aria-label="Remove rule" onClick={() => setEditing({ ...editing, rules: editing.rules.filter((_, i) => i !== index) })}><X size={15} /></button>}
        </div>)}</div>
        <div className="reports-editor-foot">
          <button type="button" className="text-action" onClick={() => setEditing({ ...editing, rules: [...editing.rules, blankRule()] })}><Plus size={14} /> Add rule</button>
          <span className="reports-preview"><Layers size={14} /> {preview} of {profiles.length} students in view match</span>
          <span className="reports-editor-buttons"><button type="button" className="button button-outline" onClick={() => setEditing(null)}>Cancel</button><button type="button" className="button button-primary" onClick={save}>Save group</button></span>
        </div>
      </div>}
      {groups.length ? <div className="reports-saved">{groups.map(group => {
        const members = membersOf(group);
        return <article key={group.id} className={`reports-saved-card ${viewing === group.id ? 'selected' : ''}`}>
          <header><div><b>{group.name}</b><small>By {group.ownerName} ({group.ownerRole})</small></div><span className="reports-count">{members.length}</span></header>
          {group.description && <p>{group.description}</p>}
          <p className="reports-rule-text">{describeRules(group.rules)}</p>
          <div className="reports-saved-actions">
            <button type="button" className="text-action" onClick={() => setViewing(viewing === group.id ? '' : group.id)}>{viewing === group.id ? 'Hide students' : 'View students'}</button>
            <button type="button" className="reports-mini" disabled={!members.length} onClick={() => run(`${group.name} list`, () => downloadCsv(group.name, studentColumns(), members))}><Download size={14} /> CSV</button>
            {canEdit(group) && <><button type="button" className="icon-btn" aria-label={`Edit ${group.name}`} title="Edit" onClick={() => setEditing({ ...group, rules: group.rules.map(rule => ({ ...rule })) })}><Pencil size={14} /></button>
              <button type="button" className="icon-btn" aria-label={`Delete ${group.name}`} title="Delete" onClick={() => remove(group)}><Trash2 size={14} /></button></>}
          </div>
        </article>;
      })}</div> : !editing && <EmptyState icon={Award} title="No saved groups yet">Create one with "New group". Everyone in the department sees the groups you save.</EmptyState>}
    </section>
    {viewed && <StudentTable title={viewed.name} profiles={membersOf(viewed)} scopeText={`${scopeText} · ${describeRules(viewed.rules)}`} onStudent={onStudent} run={run} clear={() => setViewing('')} />}
  </>;
}
