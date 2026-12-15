import { students as testStudents } from '../data/mock';
import { dataStore } from './dataStore';
import { readDemoState, writeDemoState } from '../utils/storage';

const KEY = 'flagship.academic-scenario';
export const scenarioMeta = {
  id: 'SCN-CS302-CSE-B', institution: 'Fictional Northstar College of Engineering', department: 'Computer Science',
  classId: 'CSE-B-2026-S7', section: 'CSE · B', course: 'CS302 · Database Systems',
  assessment: 'Unit 2: Relational Design and SQL', assessmentDate: '2026-10-16', followUp: 'Topic reassessment', followUpDate: '2026-10-30', threshold: 60,
};

// Built from the live student records each time they change (not once at load, when the shared data may
// not have arrived yet, which left the review showing 0 of 0).
let cache = { source: null, rows: [] };
function buildRows() {
  const live = dataStore.getStudents();
  const source = live.length ? live : testStudents;
  if (cache.source === source) return cache.rows;
  const cohort = source.filter(student => student.section === scenarioMeta.section).slice(0, 40);
  cache = { source, rows: cohort.map(toRow) };
  return cache.rows;
}
function toRow(student, index) {
  const initial = index < 14 ? 42 + ((index * 7) % 18) : 60 + ((index * 11) % 31);
  const previous = Math.max(35, Math.min(98, initial + (index % 4 === 0 ? -5 : 9)));
  const followUp = index < 6 ? 49 + (index * 2) : index < 14 ? 61 + ((index * 3) % 12) : Math.min(89, initial + 4 + (index % 8));
  const topics = score => [
    { name: 'SQL joins', score: score - 7 },
    { name: 'Normalization', score: score - 3 },
    { name: 'Transactions', score: score + 10 },
  ].map(item => ({ ...item, score: Math.max(0, Math.min(100, item.score)) }));
  return {
    studentId: student.id, name: student.name, section: student.section, attendance: student.attendance,
    previousScore: previous, score: initial, topics: topics(initial),
    followUpScore: followUp, followUpTopics: topics(followUp),
    competency: 'Relational data modelling and query design', source: 'Synthetic assessment ledger · SCN-CS302-CSE-B',
  };
}

const recommendations = [
  { id: 'REC-CS302-01', title: 'Targeted revision session', action: 'Run a 60-minute worked session on SQL joins and normalization, followed by two guided practice sets.', why: 'The recent assessment shows the largest shortfall in SQL joins and normalization; 14 of 40 scores are below 60.', ownerRole: 'Faculty', ownerId: 'faculty:karthik-s', ownerName: 'Prof. Karthik S', timing: 'Within 7 days', measure: 'Completion of both practice sets and topic reassessment scores.', limitation: 'A session may not address individual learning needs; follow-up results are not guaranteed.' },
  { id: 'REC-CS302-02', title: 'Small-group mentoring', action: 'Invite the 14 students below threshold to two tutor check-ins and agree one study goal per student.', why: 'Fourteen student-level records meet the transparent score rule. Attendance is available as context, not proof of cause.', ownerRole: 'Tutor', ownerId: 'tutor:meera-nair', ownerName: 'Dr. Meera Nair', timing: 'Two check-ins over 10 days', measure: 'Recorded check-in completion and reassessment participation.', limitation: 'The grouping is based on one synthetic assessment and should be reviewed with the students.' },
  { id: 'REC-CS302-03', title: 'Practice and short reassessment', action: 'Share topic-specific SQL and normalization exercises, then conduct a 20-minute reassessment.', why: 'Topic-level scores are calculated from the same 40 student assessment records.', ownerRole: 'Faculty', ownerId: 'faculty:karthik-s', ownerName: 'Prof. Karthik S', timing: 'Before the next unit', measure: 'Compare the number below 60 and topic means in the seeded follow-up assessment.', limitation: 'The follow-up is synthetic and cannot establish that an intervention caused a score change.' },
];
const seed = {
  recommendations: recommendations.map(item => ({ ...item, status: 'Pending', decision: null })), tasks: [],
  timeline: [
    { id: 'EV-001', at: '2026-10-16T12:00:00+05:30', type: 'concern', title: 'Concern identified', detail: '14 of 40 assessed students scored below 60 in CS302 Unit 2.' },
    { id: 'EV-002', at: '2026-10-16T13:00:00+05:30', type: 'evidence', title: 'Evidence reviewed', detail: 'Assessment history, topic scores, attendance, and competency rubric are available for drill-down.' },
    { id: 'EV-003', at: '2026-10-17T09:00:00+05:30', type: 'recommendation', title: 'Recommendations prepared', detail: 'Three transparent rule-based options are available for HOD review.' },
    { id: 'EV-004', at: '2026-10-30T12:00:00+05:30', type: 'outcome', title: 'Seeded synthetic follow-up assessment', detail: 'Demo result: 6 of 40 students are below 60. This observed difference does not establish intervention causality.' },
  ],
};
const clone = value => JSON.parse(JSON.stringify(value));
function read() { return readDemoState(KEY, clone(seed)); }
function write(next) {
  writeDemoState(KEY, next);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('student360:academic-scenario-change'));
  return next;
}
const actorIds = { Faculty: 'faculty:karthik-s', Tutor: 'tutor:meera-nair' };

export const academicScenarioService = {
  meta: scenarioMeta,
  get records() { return buildRows(); },
  summary() {
    const assessmentRows = buildRows();
    const countBelow = field => assessmentRows.filter(row => row[field] < scenarioMeta.threshold).length;
    const topicMean = field => Object.fromEntries(['SQL joins', 'Normalization', 'Transactions'].map(name => {
      const values = assessmentRows.map(row => row[field].find(topic => topic.name === name)?.score).filter(Number.isFinite);
      return [name, values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1)) : 0];
    }));
    return {
      assessed: assessmentRows.length, below: countBelow('score'), belowRate: assessmentRows.length ? Number((countBelow('score') / assessmentRows.length * 100).toFixed(1)) : 0,
      average: Number((assessmentRows.reduce((sum, row) => sum + row.score, 0) / (assessmentRows.length || 1)).toFixed(1)),
      previousBelow: countBelow('previousScore'), followUpBelow: countBelow('followUpScore'),
      attendanceBelow: assessmentRows.filter(row => row.attendance < 75).length,
      topicMeans: { current: topicMean('topics'), followUp: topicMean('followUpTopics') },
    };
  },
  state: read,
  decide(id, decision, note, dueDate, assigneeRole, assigneeId, revisedAction = '') {
    if (!['HOD'].includes(decision.role)) throw new Error('Only the HOD demo role can decide a recommendation.');
    if (!['approve', 'reject', 'modify'].includes(decision.action)) throw new Error('Choose approve, reject, or request modification.');
    if (!note?.trim()) throw new Error('Add a decision note before recording this decision.');
    if (!dueDate) throw new Error('Choose a follow-up date.');
    const rows = read(); const item = rows.recommendations.find(row => row.id === id);
    if (!item || item.status !== 'Pending' && item.status !== 'Modification requested') throw new Error('This recommendation is no longer awaiting a decision.');
    const actionLabel = { approve: 'Approved', reject: 'Rejected', modify: 'Modification requested' }[decision.action];
    const role = assigneeRole || item.ownerRole;
    if (!['Faculty', 'Tutor'].includes(role)) throw new Error('Assign the work to a Faculty member or Tutor.');
    const ownerId = assigneeId || actorIds[role];
    if (ownerId !== actorIds[role]) throw new Error('Choose the assigned demo owner for this role.');
    const ownerName = role === 'Tutor' ? 'Dr. Meera Nair' : 'Prof. Karthik S';
    const finalAction = decision.action === 'approve' && revisedAction.trim() ? revisedAction.trim() : item.action;
    const updated = { ...item, action: finalAction, status: actionLabel, decision: { action: actionLabel, note: note.trim(), at: new Date().toISOString(), by: 'Dr. Priya Nair', dueDate, ownerRole: role, ownerId, ownerName } };
    rows.recommendations = rows.recommendations.map(row => row.id === id ? updated : row);
    rows.timeline.unshift({ id: `EV-${Date.now()}`, at: updated.decision.at, type: 'decision', title: `HOD ${actionLabel.toLowerCase()}`, detail: `${item.title} · ${note.trim()}` });
    if (decision.action === 'approve') {
      const task = { id: `ACT-${id}`, recommendationId: id, title: item.title, instructions: finalAction, ownerRole: role, ownerId, ownerName, dueDate, status: 'Assigned', steps: [{ id: 'prepare', label: 'Review the linked assessment and student scope', done: false }, { id: 'deliver', label: role === 'Tutor' ? 'Complete the scheduled mentoring follow-up' : 'Deliver the planned class activity', done: false }, { id: 'record', label: 'Record the activity and submit evidence for review', done: false }], notes: [], blocker: '' };
      rows.tasks = [task, ...rows.tasks.filter(value => value.id !== task.id)];
      rows.timeline.unshift({ id: `EV-${Date.now()}-task`, at: updated.decision.at, type: 'task', title: 'Action routed', detail: `${task.id} assigned to ${ownerName} (${role}), due ${dueDate}.` });
    }
    return write(rows);
  },
  updateTask(id, patch, role) {
    if (!['Faculty', 'Tutor'].includes(role)) throw new Error('Only an assigned Tutor or Faculty member may update this task.');
    const rows = read(); const task = rows.tasks.find(row => row.id === id);
    if (!task || task.ownerRole !== role || task.ownerId !== actorIds[role]) throw new Error('This action is outside your assigned workspace.');
    if (patch.note) task.notes.push({ text: patch.note.trim(), at: new Date().toISOString(), by: task.ownerName });
    if (patch.stepId) task.steps = task.steps.map(step => step.id === patch.stepId ? { ...step, done: Boolean(patch.done) } : step);
    if (patch.blocker !== undefined) task.blocker = patch.blocker.trim();
    if (patch.status && ['Acknowledged', 'In progress', 'Submitted for review'].includes(patch.status)) task.status = patch.status;
    return write(rows);
  },
  completeReview(id, role, note) {
    if (role !== 'HOD') throw new Error('Only the HOD may accept a completed action.');
    if (!note?.trim()) throw new Error('Add an outcome review note.');
    const rows = read(); const task = rows.tasks.find(row => row.id === id);
    if (!task || task.status !== 'Submitted for review') throw new Error('The action must be submitted for HOD review first.');
    task.status = 'Completed'; task.reviewNote = note.trim(); task.reviewedAt = new Date().toISOString();
    rows.timeline.unshift({ id: `EV-${Date.now()}`, at: task.reviewedAt, type: 'completion', title: 'Follow-up accepted', detail: `${task.id} completed · ${note.trim()}` });
    return write(rows);
  },
};
