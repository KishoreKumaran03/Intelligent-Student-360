import { useMemo, useState } from 'react';
import { Target, Plus, CheckCircle2 } from 'lucide-react';
import { students } from '../data/mock';

const seedInitiatives = [
  { id: 'DEV-001', name: 'DSA improvement programme', capability: 'DSA and problem-solving', target: 'CSE · A and CSE · B', owner: 'Prof. Karthik S', status: 'Planned', criteria: 'At least 70% of assessed students complete two practice assessments' },
  { id: 'DEV-002', name: 'Technical presentation workshop', capability: 'Communication and presentation', target: 'Semester 7', owner: 'Dr. Meera Nair', status: 'In progress', criteria: 'Each participating class presents one reviewed project' },
];

export default function DepartmentDevelopment() {
  const [initiatives, setInitiatives] = useState(seedInitiatives);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const gaps = useMemo(() => {
    const counts = new Map();
    students.forEach((student) => (student.gaps || []).forEach((gap) => counts.set(gap, (counts.get(gap) || 0) + 1)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([capability, belowTarget]) => ({ capability, assessed: students.length, belowTarget, meetingTarget: students.length - belowTarget, coverage: 100 - Math.round((belowTarget / students.length) * 100) }));
  }, []);
  const create = () => {
    if (!name.trim()) return;
    setInitiatives([{ id: `DEV-${Date.now()}`, name: name.trim(), capability: 'Local capability focus', target: 'Department demo cohort', owner: 'HOD / assigned coordinator', status: 'Planned', criteria: 'Define an evidence-based evaluation before completion' }, ...initiatives]);
    setName('');
    setShowForm(false);
  };
  return <div className="department-development">
    <section className="panel"><div className="eyebrow">DEPARTMENT DEVELOPMENT INTELLIGENCE</div><h2>Capability growth across the department</h2><p>Aggregate gap counts are calculated from recorded student development gaps. They are not formal competency assessments or predictive scores.</p><div className="capability-grid">{gaps.map((gap) => <article className="capability-card" key={gap.capability}><div><Target size={16}/><b>{gap.capability}</b></div><strong>{gap.meetingTarget}/{gap.assessed}</strong><span>{gap.coverage}% meeting the current illustrative target · {gap.belowTarget} below target</span><small>Coverage: {gap.assessed} of {students.length} synthetic student records</small></article>)}</div></section>
    <section className="panel"><div className="panel-head"><div><div className="eyebrow">COORDINATED ACTION</div><h2>Department development initiatives</h2><p>Local demo plans with explicit owners and evaluation criteria.</p></div><button className="button button-primary" onClick={() => setShowForm(!showForm)}><Plus size={15}/> New initiative</button></div>{showForm && <div className="request-buttons"><input value={name} onChange={(event) => setName(event.target.value)} placeholder="Initiative name" /><button className="button button-primary" onClick={create}>Create plan</button></div>}<div className="initiative-list">{initiatives.map((initiative) => <article className="list-row" key={initiative.id}><CheckCircle2 size={16}/><div><b>{initiative.name}</b><small>{initiative.id} · {initiative.capability} · target {initiative.target}</small><small>Owner: {initiative.owner} · Success criteria: {initiative.criteria}</small></div><span className="status">{initiative.status}</span></article>)}</div></section>
  </div>;
}
