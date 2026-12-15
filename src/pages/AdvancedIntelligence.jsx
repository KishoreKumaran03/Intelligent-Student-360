import { useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, BarChart3, ClipboardCheck, BookOpen, CheckCircle2, ChevronDown, Download, Filter, Search, ShieldCheck, Sparkles, Users, X } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { cases, opportunities, requests, students } from '../data/mock';
import { filterRecords, groupMetric } from '../services/analyticsService';
import { buildDepartmentReport, exportAIQueryReportCsv, exportAIQueryReportPdf, exportReportCsv, exportReportPdf } from '../services/reportService';
import { listSignals, transitionSignal } from '../services/signalService';
import { workflowService } from '../services/workflowService';
import { academicScenarioService } from '../services/academicScenarioService';
import { dataStore } from '../services/dataStore';
import { Segmented } from '../components/WorkspaceKit';

const threshold = 75;
const colors = ['#4f5ae8', '#72a8f5', '#2dd4bf', '#fbbf24', '#f87171'];
const statusColors = { 'On track': '#10b981', 'Needs attention': '#f59e0b', 'High priority': '#ef4444', 'In progress': '#6d77ff' };
const attendanceBands = [
  { name: 'Below 65', min: -Infinity, max: 65 },
  { name: '65-74', min: 65, max: 75 },
  { name: '75-84', min: 75, max: 85 },
  { name: '85-94', min: 85, max: 95 },
  { name: '95+', min: 95, max: Infinity }
];
const share = (part, whole) => (whole ? Math.round((part / whole) * 100) : null);

// Macro scorecard: every value is computed from the records in scope. Targets
// are illustrative defaults a department would agree on, not institutional policy.
export function buildScorecard(rows, caseRows) {
  const openCases = caseRows.filter(item => !['Resolved', 'Closed'].includes(item.status));
  return [
    { label: 'Students without arrears', value: share(rows.filter(s => !(s.arrears > 0)).length, rows.length), target: 95, basis: 'No active arrear on record' },
    { label: 'Attendance compliance', value: share(rows.filter(s => s.attendance >= threshold).length, rows.length), target: 90, basis: `Attendance at or above ${threshold}%` },
    { label: 'Continuous assessment on target', value: share(rows.filter(s => s.cia >= 60).length, rows.length), target: 85, basis: 'CIA average at or above 60%' },
    { label: 'Placement readiness', value: share(rows.filter(s => s.readiness >= 70).length, rows.length), target: 80, basis: 'Readiness index at or above 70' },
    { label: 'Mentor coverage', value: share(rows.filter(s => s.mentor && s.mentor !== 'Unassigned').length, rows.length), target: 100, basis: 'Student has a named mentor' },
    { label: 'Open cases with owner and due date', value: share(openCases.filter(item => item.owner && item.due).length, openCases.length), target: 100, basis: `${openCases.length} open case${openCases.length === 1 ? '' : 's'} checked` }
  ];
}

function MacroScorecard({ rows }) {
  const items = buildScorecard(rows, cases);
  return <Section eyebrow="MACRO SCORECARD" title="Department health against targets" detail="Computed from the records in scope. Targets are illustrative defaults, shown as the marker on each bar.">
    <div className="scorecard-grid">{items.map(item => {
      const met = item.value != null && item.value >= item.target;
      const tone = item.value == null ? 'none' : met ? 'met' : item.target - item.value <= 10 ? 'near' : 'gap';
      return <article className={`scorecard-item ${tone}`} key={item.label}>
        <div className="scorecard-top"><span>{item.label}</span><em>{item.value == null ? 'No data' : met ? 'On target' : `${item.target - item.value} pts to target`}</em></div>
        <b>{item.value == null ? '—' : `${item.value}%`}</b>
        <div className="scorecard-bar" role="img" aria-label={`${item.label}: ${item.value == null ? 'no data' : `${item.value} percent`}, target ${item.target} percent`}><i style={{ width: `${item.value ?? 0}%` }} /><u style={{ left: `${item.target}%` }} /></div>
        <small>Target {item.target}% · {item.basis}</small>
      </article>;
    })}</div>
  </Section>;
}

// Course health, from the imported Attendance and Assessments records.
function CourseHealth() {
  const courses = dataStore.getCourses();
  const semesters = [...new Set(courses.map(course => course.semester).filter(Boolean))].sort((a, b) => a - b);
  // One semester at a time, starting with the latest (the current one).
  const [chosen, setSemester] = useState('');
  if (!courses.length) return null;
  const semester = semesters.map(String).includes(chosen) ? chosen : String(semesters[semesters.length - 1] ?? '');
  const order = { 'At risk': 0, Watch: 1, Healthy: 2 };
  const shown = courses.filter(course => !semesters.length || String(course.semester) === semester).sort((a, b) => order[a.health] - order[b.health] || (a.average ?? 0) - (b.average ?? 0));
  const courseCount = (name) => courses.filter(course => String(course.semester) === name).length;
  return <Section eyebrow="ACADEMIC QUALITY" title="Course health" detail="Per course: class attendance and continuous-assessment (CIA) average. At risk: CA average below 60%, or 30% or more of students with a CA average below 60%. Watch: 15% or more of students with a CA average below 60%, or class attendance under 78%." action={semesters.length > 1 && <Segmented label="Semester" value={semester} onChange={setSemester} options={semesters.map(value => ({ label: `Semester ${value}`, value: String(value), count: courseCount(String(value)) }))} />}>
    <div className="course-health-grid">{shown.map(course => <article className={`course-health ${course.health === 'At risk' ? 'risk' : course.health === 'Watch' ? 'watch' : 'healthy'}`} key={course.courseCode}>
      <header><div><small>{course.courseCode}{course.semester ? ` · Semester ${course.semester}` : ''}</small><b>{course.courseName}</b></div><span className="course-health-pill"><i />{course.health}</span></header>
      <p>{course.faculty.join(', ') || 'Faculty not recorded'} · {course.students} students{course.sections.length ? ` · ${course.sections.join(', ')}` : ''}</p>
      <div className="course-health-stats">
        <div><small>Class attendance</small><b>{course.attendance ?? '—'}%</b></div>
        <div><small>Class CA average</small><b>{course.average ?? '—'}%</b></div>
        <div title={`Students whose continuous-assessment (CIA) average is below 60%, out of ${course.students}`}><small>Students below 60% CA</small><b className={course.belowAverage ? 'low' : ''}>{course.belowAverage}<span className="course-health-of"> / {course.students}</span></b></div>
        <div title={`Students whose attendance is below 75%, out of ${course.students}`}><small>Students under 75% attendance</small><b className={course.belowAttendance ? 'low' : ''}>{course.belowAttendance}<span className="course-health-of"> / {course.students}</span></b></div>
      </div>
      <div className="course-health-bars">{course.assessments.map(item => <div key={item.name} title={`${item.name}: ${item.average}% class average on ${item.date}`}><span>{item.name}</span><i><u style={{ width: `${item.average ?? 0}%` }} /></i><em>{item.average}%</em></div>)}</div>
    </article>)}</div>
  </Section>;
}

function DemoBadge({ children = 'Institutional Intelligence' }) {
  return <span className="intelligence-badge"><ShieldCheck size={12} />{children}</span>;
}

function Kpi({ label, value, detail, tone = 'blue' }) {
  return <article className={`intelligence-kpi ${tone}`}><small>{label}</small><b>{value}</b><span>{detail}</span></article>;
}

function Section({ eyebrow, title, detail, children, action }) {
  return <section className="panel intelligence-section">
    <div className="panel-head"><div><div className="eyebrow">{eyebrow}</div><h2>{title}</h2><p>{detail}</p></div>{action}</div>
    {children}
  </section>;
}

function FilterBar({ filters, setFilters, sections }) {
  const active = Object.entries(filters).filter(([key, value]) => value && !(key === 'period' && value === 'Current semester')).length;
  const set = (key, value) => setFilters(current => ({ ...current, [key]: value }));
  return <div className="intelligence-filter-bar">
    <label><Search size={14} /><input value={filters.search} onChange={event => set('search', event.target.value)} placeholder="Search students or register IDs" /></label>
    <select value={filters.section} onChange={event => set('section', event.target.value)}><option value="">All classes</option>{sections.map(section => <option key={section}>{section}</option>)}</select>
    <select value={filters.concern} onChange={event => set('concern', event.target.value)}><option value="">All statuses</option><option>Needs attention</option><option>High priority</option><option>On track</option></select>
    <select value={filters.period} onChange={event => set('period', event.target.value)}><option>Current semester</option><option>Previous semester · illustrative</option><option>Academic year · illustrative</option></select>
    <button className="button button-outline small" onClick={() => setFilters({ search: '', section: '', concern: '', period: 'Current semester' })}><Filter size={13} />Clear {active ? `(${active})` : ''}</button>
  </div>;
}

function AttentionDrawer({ student, signal, onClose, onStudent, onPage, onAction }) {
  if (!student || !signal) return null;
  const next = signal.status === 'new' ? 'assigned' : signal.status === 'assigned' ? 'in_progress' : signal.status === 'in_progress' ? 'resolved' : null;
  return <div className="intelligence-drawer-scrim" onClick={onClose}><aside className="intelligence-drawer" onClick={event => event.stopPropagation()}>
    <header><div><div className="eyebrow">EVIDENCE & FOLLOW-UP</div><h2>{student.name}</h2><small>{student.id} · {student.section} · {student.program}</small></div><button className="icon-btn" onClick={onClose} aria-label="Close evidence drawer"><X size={18} /></button></header>
    <DemoBadge>Early Intervention Signal</DemoBadge>
    <div className="drawer-highlight"><AlertCircle size={18} /><div><b>{signal.title}</b><p>{signal.summary}</p></div></div>
    <div className="evidence-facts"><div><small>Observed attendance</small><b>{student.attendance}%</b></div><div><small>Assessment average</small><b>{student.cia}%</b></div><div><small>Arrears</small><b>{student.arrears}</b></div></div>
    <Section eyebrow="Observed information" title="Why this record is flagged" detail="The demo rule uses available student records; it is not a prediction."><div className="evidence-list">{signal.evidence.map(item => <div className="evidence-item" key={item.id}><CheckCircle2 size={15} /><div><b>{item.source}</b><span>{item.value} · {item.freshness}</span><small>Rule: {item.criteria}</small></div></div>)}</div></Section>
    <Section eyebrow="Interpretation" title="Recommended follow-up" detail="Suggested action is a prototype recommendation and has not been communicated externally."><p className="recommendation-copy">{signal.action}</p><div className="workflow-status-line"><span>Status</span><strong>{signal.status.replace('_', ' ')}</strong><span>Owner</span><strong>{signal.owner}</strong></div></Section>
    <div className="drawer-actions"><button className="button button-outline" onClick={() => { onStudent(student); onClose(); }}>Open Student 360 <ArrowRight size={14} /></button>{next && <button className="button button-primary" onClick={() => { try { transitionSignal(signal.id, next, {}, 'HOD'); onAction(`Local intervention moved to ${next.replace('_', ' ')}`); onClose(); } catch (error) { onAction(error instanceof Error ? error.message : 'Intervention update failed'); } }}>Move to {next.replace('_', ' ')}</button>}</div>
    <button className="text-action" onClick={() => { onPage('Cases'); onClose(); }}>Open related cases and workflow history <ArrowRight size={14} /></button>
  </aside></div>;
}

function AttentionPanel({ records, onStudent, onPage, onAction }) {
  const [selected, setSelected] = useState(null);
  const signals = listSignals('HOD');
  const rows = records.filter(student => student.attendance < threshold || student.arrears > 0).map(student => ({ student, signal: signals.find(item => item.entityId === student.id) })).filter(item => item.signal);
  return <Section eyebrow="PRIORITIZED ACTIONS" title="Student attention queue" detail="Observed indicators are grouped into a local intervention workflow.">
    <div className="attention-list">{rows.slice(0, 6).map(({ student, signal }) => <button className="attention-row" key={signal.id} onClick={() => setSelected({ student, signal })}><span className={`severity-dot ${signal.severity}`} /><div><b>{student.name} <small>{student.id}</small></b><span>{signal.summary}</span><small>Owner: {signal.owner} · Due {signal.dueDate}</small></div><strong>{signal.status.replace('_', ' ')}</strong><ArrowRight size={15} /></button>)}</div>
    {!rows.length && <div className="empty-state"><CheckCircle2 size={20} /><b>No attention records match the current scope.</b><span>Try clearing the filters or inspect the academic intelligence page.</span></div>}
    {selected && <AttentionDrawer {...selected} onClose={() => setSelected(null)} onStudent={onStudent} onPage={onPage} onAction={onAction} />}
  </Section>;
}

function QueryDemo({ onStudent, onPage, onAction }) {
  const [query, setQuery] = useState('');
  const [answer, setAnswer] = useState(null);
  const questions = ['Which students have attendance below 75%?', 'Which students have recorded academic concerns?', 'What are the most common competency gaps?', 'Which interventions require follow-up?'];
  const run = value => {
    const text = (value || query).trim();
    setQuery(text);
    if (/attendance/i.test(text)) {
      const rows = students.filter(student => student.attendance < threshold);
      setAnswer({ title: 'Attendance below the configured threshold', summary: `${rows.length} synthetic student records are below ${threshold}%.`, rows, action: 'Review attendance context with the assigned mentor.' });
    } else if (/competenc|skill gap/i.test(text)) {
      const counts = Object.entries(students.flatMap(student => student.gaps).reduce((result, gap) => ({ ...result, [gap]: (result[gap] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
      setAnswer({ title: 'Most common recorded competency gaps', summary: 'Counts are calculated from the demo skills and gap arrays.', gaps: counts, action: 'Use the competency workspace to connect gaps to development actions.' });
    } else if (/intervention|follow-up/i.test(text)) {
      const rows = listSignals('HOD').filter(signal => !['resolved', 'dismissed'].includes(signal.status)).map(signal => students.find(student => student.id === signal.entityId)).filter(Boolean);
      setAnswer({ title: 'Interventions requiring follow-up', summary: `${rows.length} local attention records remain open.`, rows, action: 'Open the attention queue and move a record through its local workflow.' });
    } else {
      const rows = students.filter(student => student.status !== 'On track');
      setAnswer({ title: 'Recorded academic concerns', summary: `${rows.length} synthetic records have a non-on-track status.`, rows, action: 'Review evidence before creating or updating an intervention.' });
    }
  };
  return <Section eyebrow="SIMULATED NATURAL-LANGUAGE ANALYTICS" title="Ask the department workspace" detail="Supported questions are calculated locally from synthetic records; this is separate from the documentation assistant.">
    <DemoBadge>Department Analytics</DemoBadge>
    <div className="query-demo"><div className="query-input"><Sparkles size={16} /><input value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => event.key === 'Enter' && run()} placeholder="Ask about attendance, concerns, gaps, or follow-up" /><button className="button button-primary small" onClick={() => run()}>Run query</button></div><div className="query-suggestions">{questions.map(question => <button key={question} onClick={() => run(question)}>{question}</button>)}</div></div>
    {answer && <div className="query-answer"><div><div className="eyebrow">LOCAL QUERY RESULT</div><h3>{answer.title}</h3><p>{answer.summary}</p><small>{answer.action}</small><div className="query-report-actions"><button className="button button-outline small" onClick={() => { try { exportAIQueryReportCsv(answer); onAction?.('AI query CSV report downloaded.'); } catch (error) { onAction?.(error instanceof Error ? error.message : 'AI report export failed'); } }}><Download size={13} />Download CSV</button><button className="button button-primary small" onClick={async () => { try { await exportAIQueryReportPdf(answer); onAction?.('AI query PDF report downloaded.'); } catch (error) { onAction?.(error instanceof Error ? error.message : 'AI report export failed'); } }}><Download size={13} />Download PDF</button></div></div><div className="query-result-list">{answer.rows?.slice(0, 5).map(student => <button key={student.id} onClick={() => onStudent(student)}><span>{student.name}</span><small>{student.id} · {student.attendance}% attendance · CGPA {student.cgpa}</small><ArrowRight size={14} /></button>)}{answer.gaps?.map(([gap, count]) => <div className="query-gap" key={gap}><span>{gap}</span><b>{count} records</b></div>)}</div><button className="text-action" onClick={() => onPage('Academic Intelligence')}>Open academic intelligence <ArrowRight size={14} /></button></div>}
  </Section>;
}

function HODCommandCentre({ userName, onEvidence, onStudent, onPage, onAction }) {
  const [filters, setFilters] = useState({ search: '', section: '', concern: '', period: 'Current semester' });
  const scoped = useMemo(() => filterRecords(students, { search: filters.search, section: filters.section, status: filters.concern }), [filters]);
  const attendance = scoped.filter(student => Number.isFinite(student.attendance));
  const avgAttendance = attendance.length ? attendance.reduce((sum, student) => sum + student.attendance, 0) / attendance.length : null;
  const avgCgpa = scoped.length ? scoped.reduce((sum, student) => sum + student.cgpa, 0) / scoped.length : null;
  const attention = scoped.filter(student => student.attendance < threshold || student.arrears > 0);
  const sections = [...new Set(students.map(student => student.section))];
  const pendingDecisions = requests.filter(item => ['Pending', 'Under review', 'Needs information'].includes(item.status)).length;
  const openCases = cases.filter(item => !['Resolved', 'Closed'].includes(item.status)).length;
  const bySection = groupMetric(scoped, { dimension: 'section', metric: 'attendance', operation: 'mean', sort: 'asc' }).map(row => ({ name: row.name.replace('CSE · ', ''), attendance: Number(row.value.toFixed(1)), students: row.count }));
  const distribution = ['On track', 'Needs attention', 'High priority', 'In progress'].map(name => ({ name, value: scoped.filter(student => student.status === name).length })).filter(entry => entry.value > 0 || entry.name !== 'In progress');
  const bands = attendanceBands.map(band => ({ name: band.name, students: attendance.filter(student => student.attendance >= band.min && student.attendance < band.max).length, below: band.max <= threshold }));

  return <div className="advanced-intelligence"><div className="hero-row">
      <section className="hero-card">
        <div className="hero-copy">
          <div className="eyebrow">CSE · DEPARTMENT COMMAND CENTRE</div>
          <h2>Hello, {userName || 'there'}</h2>
          <p>{students.length ? `${attention.length} of ${scoped.length} students meet the attention rule, and ${pendingDecisions} request${pendingDecisions === 1 ? '' : 's'} await your decision.` : 'No student records are loaded yet. Load the demo cohort or import data to begin.'}</p>
          <div className="hero-actions"><button className="button hero-button" onClick={() => onPage('Requests & Approvals')}>Review approvals <ArrowRight size={15} /></button><button className="button hero-ghost" onClick={() => onPage('Students')}>Open directory</button></div>
        </div>
        <div className="hero-art" aria-hidden="true"><span /><span /><span /></div>
      </section>
      <button className="hero-side" onClick={() => onPage('Requests & Approvals')}>
        <span className="hero-side-top"><span><ClipboardCheck size={16} /> Pending requests</span><i><ArrowRight size={15} /></i></span>
        <span className="hero-side-value"><b>{pendingDecisions}</b> awaiting you</span>
        <span className="hero-side-note">{openCases} open case{openCases === 1 ? '' : 's'} · {requests.length} request{requests.length === 1 ? '' : 's'} routed to the department</span>
      </button>
    </div>
    <FilterBar filters={filters} setFilters={setFilters} sections={sections} />
    {filters.period !== 'Current semester' && <div className="illustrative-note"><Sparkles size={14} /> Historical comparison is illustrative because the demo dataset contains one current reporting period.</div>}
    <div className="metric-grid intelligence-kpis"><Kpi label="STUDENTS IN SCOPE" value={scoped.length} detail="Current filtered cohort" /><Kpi label="AVG ATTENDANCE" value={avgAttendance == null ? '—' : `${avgAttendance.toFixed(1)}%`} detail="Non-missing values only" tone="amber" /><Kpi label="AVG CGPA" value={avgCgpa == null ? '—' : avgCgpa.toFixed(2)} detail="Current synthetic records" tone="green" /><Kpi label="NEEDS ATTENTION" value={attention.length} detail="Attendance < 75% or arrears" tone="red" /></div>
    <div className="dashboard-grid top-grid"><Section eyebrow="DEPARTMENT PULSE" title="Attendance distribution" detail={`Students per attendance band · bands below the ${threshold}% rule are highlighted`} action={<button className="text-action" onClick={() => onPage('Academic Intelligence')}>Explore analytics <ArrowRight size={14} /></button>}><div className="chart-area intelligence-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={bands} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}><CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--muted)' }} /><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--muted)' }} /><Tooltip cursor={{ fill: 'rgba(79,90,232,.06)' }} /><Bar dataKey="students" name="Students" radius={[7, 7, 0, 0]} maxBarSize={64}>{bands.map(band => <Cell key={band.name} fill={band.below ? '#f59e0b' : '#4f5ae8'} />)}</Bar></BarChart></ResponsiveContainer></div><div className="chart-legend"><span><i className="legend-dot" style={{ background: '#f59e0b' }} />Below {threshold}% rule</span><span><i className="legend-dot" style={{ background: '#4f5ae8' }} />At or above {threshold}%</span></div></Section><Section eyebrow="STUDENT HEALTH" title="Attention mix" detail="Counts derived from the filtered student records."><div className="health-chart"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={distribution} dataKey="value" nameKey="name" innerRadius={58} outerRadius={84} paddingAngle={3} stroke="none" cornerRadius={5}>{distribution.map(entry => <Cell key={entry.name} fill={statusColors[entry.name]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer><div className="chart-legend vertical">{distribution.map(entry => <span key={entry.name}><i style={{ background: statusColors[entry.name] }} />{entry.name} <b>{entry.value}</b></span>)}</div></div></Section></div>
    <div className="dashboard-grid lower-grid"><Section eyebrow="CLASS COMPARISON" title="Attendance by class" detail="Mean attendance uses available student records."><div className="chart-area small-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={bySection} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}><CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--muted)' }} /><YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--muted)' }} /><Tooltip cursor={{ fill: 'rgba(79,90,232,.06)' }} /><Bar dataKey="attendance" name="Mean attendance %" fill="#4f5ae8" radius={[7, 7, 0, 0]} maxBarSize={72} /></BarChart></ResponsiveContainer></div></Section><Section eyebrow="DECISION CONTEXT" title="What needs attention now?" detail="Select a record to inspect observed evidence and a suggested local action."><div className="decision-summary"><div><AlertCircle size={17} /><b>{attention.length} records</b><span>meet the configured attention rule</span></div><button className="button button-outline" onClick={() => onPage('Cases')}>Open cases <ArrowRight size={14} /></button><button className="button button-outline" onClick={() => onPage('Reports')}>Build report <Download size={14} /></button></div></Section></div>
    <MacroScorecard rows={scoped} />
    <CourseHealth />
    <Section eyebrow="FLAGSHIP CLASS SIGNAL" title="CS302 · CSE-B learning-gap review" detail={`${academicScenarioService.summary().below} of ${academicScenarioService.summary().assessed} students scored below 60 in Unit 2. Assessment date: ${academicScenarioService.meta.assessmentDate}.`} action={<button className="button button-primary small" onClick={() => onPage('Academic Intelligence')}>Inspect evidence <ArrowRight size={13}/></button>}><div className="scenario-note"><AlertCircle size={15}/> Transparent rule · score below 60 · linked student rows, topic scores, attendance context, HOD recommendations, and cross-role follow-up.</div></Section><AttentionPanel records={scoped} onStudent={onStudent} onPage={onPage} onAction={onAction} /><QueryDemo onStudent={onStudent} onPage={onPage} onAction={onAction} />
  </div>;
}

function AcademicWorkspace({ onStudent, onPage }) {
  const [filters, setFilters] = useState({ search: '', section: '', concern: '', period: 'Current semester' });
  const rows = useMemo(() => filterRecords(students, { search: filters.search, section: filters.section, status: filters.concern }), [filters]);
  const groups = groupMetric(rows, { dimension: 'section', metric: 'cgpa', operation: 'mean', sort: 'desc' }).map(row => ({ name: row.name.replace('CSE · ', ''), cgpa: Number(row.value.toFixed(2)), attendance: Number(groupMetric(rows.filter(student => student.section === row.name), { dimension: 'section', metric: 'attendance', operation: 'mean' })[0]?.value?.toFixed(1) || 0) }));
  return <div className="advanced-intelligence"><div className="intelligence-banner"><div><div className="eyebrow">ACADEMIC INTELLIGENCE</div><h2>Explore the records behind department health.</h2><p>Filter the supported demo cohort, compare classes, and open a student profile for the next level of evidence.</p></div><DemoBadge>Department Roster</DemoBadge></div><FilterBar filters={filters} setFilters={setFilters} sections={[...new Set(students.map(student => student.section))]} /><Section eyebrow="CLASS COMPARISON" title="CGPA and attendance by class" detail="A comparative view of current synthetic records."><div className="chart-area intelligence-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={groups}><CartesianGrid vertical={false} stroke="#edf0f4" /><XAxis dataKey="name" axisLine={false} tickLine={false} /><YAxis yAxisId="cgpa" domain={[0, 10]} axisLine={false} tickLine={false} /><YAxis yAxisId="attendance" orientation="right" domain={[0, 100]} axisLine={false} tickLine={false} /><Tooltip /><Bar yAxisId="cgpa" dataKey="cgpa" fill="#4f5ae8" radius={[5, 5, 0, 0]} /><Bar yAxisId="attendance" dataKey="attendance" fill="#2dd4bf" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div></Section><Section eyebrow="STUDENT DRILL-DOWN" title={`${rows.length} records in scope`} detail="Select a student to open the existing Student 360 profile."><div className="intelligence-student-grid">{rows.slice(0, 12).map(student => <button key={student.id} onClick={() => onStudent(student)}><div className="avatar avatar-lilac">{student.initials}</div><div><b>{student.name}</b><small>{student.id} · {student.section}</small></div><strong>{student.cgpa.toFixed(1)}</strong><ArrowRight size={14} /></button>)}{!rows.length && <div className="empty-state"><Search size={18} /><b>No records match these filters.</b></div>}</div></Section></div>;
}

function ReportBuilder({ onAction }) {
  const [type, setType] = useState('Department overview');
  const [section, setSection] = useState('');
  const scoped = students.filter(student => !section || student.section === section);
  const report = { title: `Student 360 · ${type}`, generatedAt: new Date().toISOString(), scope: `Computer Science · ${section || 'All classes'} · Current semester`, metrics: [{ label: 'Students in scope', value: scoped.length, source: 'student-records.demo.v1', calculation: 'Count of filtered synthetic student records' }, { label: 'Average attendance', value: `${(scoped.reduce((sum, student) => sum + student.attendance, 0) / (scoped.length || 1)).toFixed(1)}%`, source: 'attendance-register.demo.v1', calculation: 'Mean of available attendance values' }, { label: 'Average CGPA', value: (scoped.reduce((sum, student) => sum + student.cgpa, 0) / (scoped.length || 1)).toFixed(2), source: 'assessment-ledger.demo.v1', calculation: 'Mean of available CGPA values' }, { label: 'Attention records', value: scoped.filter(student => student.attendance < threshold || student.arrears > 0).length, source: 'student-records.demo.v1', calculation: 'Attendance below 75% or arrears above zero' }], notes: ['All values are synthetic demo records.', 'Historical comparisons are not available in this dataset.'] };
  const exportReport = async kind => { try { if (kind === 'csv') exportReportCsv(report); else await exportReportPdf(report); onAction(`${type} ${kind.toUpperCase()} exported from filtered demo data`); } catch (error) { onAction(error instanceof Error ? error.message : 'Report export failed'); } };
  return <div className="advanced-intelligence"><div className="intelligence-banner"><div><div className="eyebrow">REPORT BUILDER</div><h2>Configure an evidence-linked departmental report.</h2><p>Preview uses the same filtered records shown in the prototype. Exports include a demo-data disclaimer.</p></div><DemoBadge>Institutional Report Pack</DemoBadge></div><div className="panel report-builder-controls"><label>Report template<select value={type} onChange={event => setType(event.target.value)}>{['Department overview', 'Academic performance', 'Attendance analysis', 'Student attention and interventions', 'Placement readiness'].map(item => <option key={item}>{item}</option>)}</select></label><label>Class scope<select value={section} onChange={event => setSection(event.target.value)}><option value="">All classes</option>{[...new Set(students.map(student => student.section))].map(item => <option key={item}>{item}</option>)}</select></label><div className="report-actions"><button className="button button-outline" onClick={() => exportReport('csv')}><Download size={14} />CSV</button><button className="button button-primary" onClick={() => exportReport('pdf')}><Download size={14} />PDF</button></div></div><Section eyebrow="REPORT PREVIEW" title={report.title} detail={`${report.scope} · generated ${new Date().toLocaleString()}`}><div className="report-preview-grid">{report.metrics.map(metric => <div key={metric.label}><small>{metric.label}</small><b>{metric.value}</b><span>{metric.source}</span><em>{metric.calculation}</em></div>)}</div><div className="data-note"><ShieldCheck size={14} /> Synthetic demo values only. This export is not an institutional record.</div></Section></div>;
}

export { HODCommandCentre, AcademicWorkspace, ReportBuilder, QueryDemo };
