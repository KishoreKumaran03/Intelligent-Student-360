import { BookOpen, CalendarCheck2, TrendingDown, TrendingUp } from 'lucide-react';
import { dataStore } from '../services/dataStore';
import { MetaChip, StatusPill } from '../components/WorkspaceKit';

/**
 * A student's courses this semester, from the imported Attendance and Assessments records:
 * attendance (with the first four weeks against the last four) and every assessment mark.
 * Renders nothing when no course records are loaded.
 */
export default function StudentCourseRecords({ studentId }) {
  const rows = dataStore.getAcademics(studentId);
  if (!rows.length) return null;
  return <section className="kit-workspace" aria-label="Course records">
    <div className="panel-head"><div><div className="eyebrow">THIS SEMESTER · COURSE RECORDS</div><h2>Attendance and assessments by course</h2><p>Official marks and attendance are read-only. Use My Requests to ask for a correction.</p></div></div>
    <div className="kit-cards">{rows.map(row => {
      const falling = row.earlyAttendance != null && row.recentAttendance != null && row.recentAttendance < row.earlyAttendance - 5;
      const tone = (row.attendance ?? 100) < 75 || (row.average ?? 100) < 60 ? 'amber' : 'green';
      return <article className={`kit-card tone-${tone}`} key={row.id}>
        <div className="kit-card-head">
          <span className="rw-icon"><BookOpen size={19} /></span>
          <div className="kit-card-title"><small>{row.courseCode}</small><h3>{row.courseName || row.courseCode}</h3></div>
          <StatusPill status={row.average == null ? 'No marks yet' : row.average < 60 ? 'Needs attention' : 'On track'} />
        </div>
        <div className="dw-stats">
          <div><b>{row.attendance ?? '—'}%</b><small>Attendance</small></div>
          <div><b>{row.sessionsPresent} / {row.sessionsHeld}</b><small>Sessions attended</small></div>
          <div><b>{row.average ?? '—'}%</b><small>CA average</small></div>
        </div>
        <div className="kit-chips">
          <MetaChip icon={CalendarCheck2}>First four weeks {row.earlyAttendance ?? '—'}%</MetaChip>
          <MetaChip icon={falling ? TrendingDown : TrendingUp} tone={falling ? 'red' : 'blue'}>Last four weeks {row.recentAttendance ?? '—'}%</MetaChip>
        </div>
        <div className="s360-assessments">{row.assessments.map(item => <div className={item.percent < 60 ? 'low' : ''} key={item.name}>
          <span><b>{item.name}</b><small>{item.date}{item.competency ? ` · ${item.competency}` : ''}{item.topics?.length ? ` · ${item.topics.join(', ')}` : ''}</small></span>
          <span className="s360-mark"><b>{item.mark} / {item.maxMark}</b><small>{item.percent}%{item.followUpScore != null ? ` · follow-up ${item.followUpScore}` : ''}</small></span>
        </div>)}</div>
      </article>;
    })}</div>
  </section>;
}
