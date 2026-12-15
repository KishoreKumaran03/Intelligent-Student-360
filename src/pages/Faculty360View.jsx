import { useMemo } from 'react';
import { ArrowLeft, BookOpen, Users, ShieldCheck } from 'lucide-react';
import { students } from '../data/mock';
import CGPAValue from '../components/CGPAValue';

const illustrativeContributions = {
  'faculty:karthik-s': ['Advanced Database Systems certification', 'Department meeting recorder', 'Database lab coordination'],
  'faculty:meera-nair': ['Tutor coordination for CSE-A', 'Mentoring workshop facilitator', 'Student development review'],
};

export default function Faculty360View({ faculty, onBack, onStudent }) {
  if (!faculty) {
    return (
      <div className="faculty-360-view">
        <button className="text-action" onClick={onBack}><ArrowLeft size={14} /> Back to Faculty directory</button>
        <div className="panel" style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
          No faculty profile selected or registered yet.
        </div>
      </div>
    );
  }

  const assignedStudents = useMemo(() => {
    if (!faculty) return [];
    if (faculty.id === 'faculty:meera-nair') return students.filter((student) => student.mentor === 'Dr. Meera Nair');
    if (faculty.id === 'faculty:karthik-s') return students.filter((student) => student.mentor === 'Prof. Karthik S' || student.section === 'CSE · B');
    return students.filter((student) => (faculty.courses || []).some((course) => student.section?.includes(course.includes('CS') ? 'CSE' : course)));
  }, [faculty]);

  const workload = (faculty.courses || []).map((course) => ({
    subject: course,
    students: assignedStudents.filter((student) => course.includes('Tutor') ? student.mentor === 'Dr. Meera Nair' : true).length,
    period: '2026–27 · academic year',
  }));

  return (
    <div className="faculty-360-view">
      <button className="text-action" onClick={onBack}><ArrowLeft size={14} /> Back to Faculty 360 directory</button>
      <header className="panel s360-hero">
        <div className="avatar profile-avatar">{(faculty.name || 'Faculty').split(' ').map((part) => part[0]).slice(0, 2).join('')}</div>
        <div className="s360-identity">
          <span className="eyebrow">FACULTY 360 · INSTITUTIONAL RECORD</span>
          <h1>{faculty.name}</h1>
          <p>{faculty.id} · {faculty.designation || 'Faculty member'} · {faculty.department}</p>
          <p>{faculty.email || 'Department contact available through institutional directory'} · Expertise: {[].concat(faculty.expertise || []).join(', ') || (faculty.courses || []).join(', ')}{faculty.workload ? ` · ${faculty.workload}` : ''}</p>
        </div>
      </header>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="eyebrow">TEACHING PORTFOLIO</div>
          <h2>Classes and subjects handled</h2>
          {workload.map((item) => <article className="list-row" key={item.subject}><BookOpen size={16} /><div><b>{item.subject}</b><small>{item.period} · {item.students} students in department scope</small></div></article>)}
          {!workload.length && <p className="data-note">No courses currently assigned.</p>}
          <p className="data-note"><ShieldCheck size={14} /> Student counts are derived from current enrolled student records.</p>
        </section>
        <section className="panel">
          <div className="eyebrow">RESPONSIBILITIES</div>
          <h2>Current assignments</h2>
          <div className="chip-list">{[...(faculty.responsibilities || []), ...(faculty.assignments || []).map((item) => item.assignment)].filter((item, index, all) => all.indexOf(item) === index).map((item) => <span className="status" key={item}>{item}</span>)}</div>
          <h3>Key contributions</h3>
          <ul>{(illustrativeContributions[faculty.id] || ['Teaching and departmental service registered in the faculty directory.']).map((item) => <li key={item}>{item}</li>)}</ul>
        </section>
      </div>
      <section className="panel">
        <div className="eyebrow">ASSIGNED STUDENTS</div>
        <h2>Open a student record from this faculty context</h2>
        {assignedStudents.length > 0 ? (
          <div className="faculty-student-grid">{assignedStudents.slice(0, 12).map((student) => <button className="faculty-student-card" key={student.id} onClick={() => onStudent(student)}><Users size={15} /><b>{student.name}</b><small>{student.id} · {student.section} · CGPA <CGPAValue value={student.cgpa} /></small></button>)}</div>
        ) : (
          <p className="data-note" style={{ padding: '1rem 0' }}>No students currently assigned to this faculty member.</p>
        )}
      </section>
    </div>
  );
}
