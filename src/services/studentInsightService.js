/**
 * Student classification for Reports & Data.
 *
 * Every number comes from records: the Achievements & Participation rows (one per student per
 * activity), the student record (CGPA, attendance, placement readiness), placement applications and
 * approved club roles. Each built-in classification states its rule, so a group can always be
 * explained. Staff can also save their own groups as rules over the same metrics; saved groups are
 * shared with the department.
 */
import { readDemoState, writeDemoState } from '../utils/storage';

export const PARTICIPATION_CATEGORIES = ['Hackathon', 'Coding contest', 'Paper presentation', 'Technical event', 'Workshop', 'Sports & cultural'];
export const ALL_CATEGORIES = [...PARTICIPATION_CATEGORIES, 'Certification', 'Internship', 'Club leadership'];
export const WIN_RESULTS = ['Winner', 'Runner-up', 'Third place', 'Best paper'];
export const PLACED_RESULTS = ['Finalist', 'Top 10', 'Shortlisted'];
const HIGH_LEVELS = ['National', 'International'];

/** Metrics a group rule can use. */
export const METRICS = [
  { id: 'events', label: 'Events taken part in', hint: 'Hackathons, contests, papers, technical events, workshops, sports and cultural' },
  { id: 'hackathons', label: 'Hackathons' },
  { id: 'contests', label: 'Coding contests' },
  { id: 'papers', label: 'Paper presentations' },
  { id: 'published', label: 'Papers published or awarded' },
  { id: 'technical', label: 'Technical events' },
  { id: 'workshops', label: 'Workshops' },
  { id: 'wins', label: 'Prizes won', hint: 'Winner, runner-up, third place or best paper' },
  { id: 'podiums', label: 'Prizes or finals', hint: 'Prizes plus finalist, top 10 or shortlisted' },
  { id: 'highLevel', label: 'National or international activities' },
  { id: 'certifications', label: 'Certifications' },
  { id: 'internships', label: 'Internships' },
  { id: 'leadership', label: 'Leadership roles', hint: 'Club office bearer or approved club responsibility' },
  { id: 'readiness', label: 'Placement readiness (%)' },
  { id: 'offers', label: 'Placement offers' },
  { id: 'cgpa', label: 'CGPA' },
  { id: 'attendance', label: 'Attendance (%)' },
];
export const metricLabel = id => METRICS.find(metric => metric.id === id)?.label || id;

const count = (rows, test) => rows.filter(test).length;

/** All metrics for one student. */
export function metricsFor(student, entries = [], applications = [], roles = []) {
  const mine = entries.filter(row => row.studentId === student.id);
  const inCategory = category => row => row.category === category;
  const participation = mine.filter(row => PARTICIPATION_CATEGORIES.includes(row.category));
  const approvedRoles = roles.filter(role => role.personId === student.id && role.status === 'Approved');
  return {
    events: participation.length,
    hackathons: count(mine, inCategory('Hackathon')),
    contests: count(mine, inCategory('Coding contest')),
    papers: count(mine, inCategory('Paper presentation')),
    published: count(mine, row => row.category === 'Paper presentation' && ['Published', 'Best paper'].includes(row.result)),
    technical: count(mine, inCategory('Technical event')),
    workshops: count(mine, inCategory('Workshop')),
    wins: count(mine, row => WIN_RESULTS.includes(row.result)),
    podiums: count(mine, row => WIN_RESULTS.includes(row.result) || PLACED_RESULTS.includes(row.result)),
    highLevel: count(participation, row => HIGH_LEVELS.includes(row.level)),
    highLevelWins: count(mine, row => WIN_RESULTS.includes(row.result) && HIGH_LEVELS.includes(row.level)),
    competitionWins: count(mine, row => ['Hackathon', 'Coding contest'].includes(row.category) && WIN_RESULTS.includes(row.result)),
    competitionFinals: count(mine, row => ['Hackathon', 'Coding contest'].includes(row.category) && PLACED_RESULTS.includes(row.result)),
    competitions: count(mine, row => ['Hackathon', 'Coding contest'].includes(row.category)),
    certifications: count(mine, inCategory('Certification')),
    internships: count(mine, inCategory('Internship')),
    leadership: count(mine, inCategory('Club leadership')) + approvedRoles.length,
    readiness: Number(student.readiness) || 0,
    offers: count(applications, row => row.studentId === student.id && row.status === 'Offer received'),
    cgpa: Number(student.cgpa) || 0,
    attendance: Number(student.attendance) || 0,
    total: mine.length,
    lastActivity: mine.map(row => row.date).filter(Boolean).sort().pop() || '',
  };
}

/** Built-in classifications. Groups are checked in order; a student lands in the first that matches. */
export const CLASSIFICATIONS = [
  { id: 'placement', title: 'Placement readiness', short: 'Placement', description: 'From the readiness score (CGPA, CA, attendance, skills, arrears) and offers received.', groups: [
    { id: 'placed', label: 'Placed', tone: 'green', rule: 'At least one offer received', test: m => m.offers > 0 },
    { id: 'ready', label: 'Placement ready', tone: 'blue', rule: 'Readiness 80% or more', test: m => m.readiness >= 80 },
    { id: 'nearly', label: 'Nearly ready', tone: 'amber', rule: 'Readiness 65–79%', test: m => m.readiness >= 65 },
    { id: 'prep', label: 'Needs preparation', tone: 'red', rule: 'Readiness under 65%', test: () => true },
  ] },
  { id: 'participation', title: 'Event participation', short: 'Participation', description: 'Hackathons, coding contests, paper presentations, technical events, workshops, sports and cultural events.', groups: [
    { id: 'high', label: 'Highly active', tone: 'green', rule: '6 or more events', test: m => m.events >= 6 },
    { id: 'active', label: 'Active', tone: 'blue', rule: '3–5 events', test: m => m.events >= 3 },
    { id: 'occasional', label: 'Occasional', tone: 'amber', rule: '1–2 events', test: m => m.events >= 1 },
    { id: 'none', label: 'Not yet participating', tone: 'red', rule: 'No events recorded', test: () => true },
  ] },
  { id: 'competitions', title: 'Hackathons & coding contests', short: 'Competitions', description: 'Results in hackathons and coding contests.', groups: [
    { id: 'winners', label: 'Prize winners', tone: 'green', rule: 'Won, runner-up or third place at least once', test: m => m.competitionWins > 0 },
    { id: 'finalists', label: 'Finalists', tone: 'blue', rule: 'Reached a final, top 10 or shortlist', test: m => m.competitionFinals > 0 },
    { id: 'participants', label: 'Participants', tone: 'amber', rule: 'Took part, no final yet', test: m => m.competitions > 0 },
    { id: 'none', label: 'Not taken part', tone: 'red', rule: 'No hackathon or contest recorded', test: () => true },
  ] },
  { id: 'papers', title: 'Paper presentations', short: 'Papers', description: 'Conference, symposium and journal papers.', groups: [
    { id: 'published', label: 'Published or awarded', tone: 'green', rule: 'A published paper or a best-paper award', test: m => m.published > 0 },
    { id: 'multiple', label: 'Regular presenter', tone: 'blue', rule: '2 or more papers presented', test: m => m.papers >= 2 },
    { id: 'presented', label: 'Presented once', tone: 'amber', rule: '1 paper presented', test: m => m.papers === 1 },
    { id: 'none', label: 'No papers yet', tone: 'red', rule: 'No paper recorded', test: () => true },
  ] },
  { id: 'achievements', title: 'Achievements won', short: 'Achievements', description: 'Prizes across every kind of activity: winner, runner-up, third place, best paper.', groups: [
    { id: 'star', label: 'Star performers', tone: 'green', rule: '3 or more prizes, or a national or international prize', test: m => m.wins >= 3 || m.highLevelWins > 0 },
    { id: 'achievers', label: 'Achievers', tone: 'blue', rule: '1–2 prizes', test: m => m.wins >= 1 },
    { id: 'participants', label: 'Participants', tone: 'amber', rule: 'Activities recorded, no prize yet', test: m => m.total > 0 },
    { id: 'none', label: 'No recorded activity', tone: 'red', rule: 'Nothing recorded', test: () => true },
  ] },
];

export function classify(metrics, classification) {
  return classification.groups.find(group => group.test(metrics)) || classification.groups[classification.groups.length - 1];
}

/** Students with their metrics and their group in every built-in classification. */
export function buildProfiles(students, entries, applications, roles) {
  return students.map(student => {
    const metrics = metricsFor(student, entries, applications, roles);
    const groups = Object.fromEntries(CLASSIFICATIONS.map(item => [item.id, classify(metrics, item)]));
    return { student, metrics, groups };
  });
}

/* ------------------------------------------------------------------ events */

/** One row per activity: how many took part, how many won, and who. */
export function eventSummary(entries, studentsById) {
  const byActivity = new Map();
  for (const row of entries) {
    if (!studentsById.has(row.studentId)) continue;
    const key = `${row.category}|${row.activity}`;
    const item = byActivity.get(key) || { key, activity: row.activity, category: row.category, level: row.level, organiser: row.organiser, dates: new Set(), participants: [] };
    if (row.date) item.dates.add(row.date);
    item.participants.push({ ...row, student: studentsById.get(row.studentId) });
    byActivity.set(key, item);
  }
  return [...byActivity.values()].map(item => {
    const dates = [...item.dates].sort();
    return {
      ...item, dates,
      date: dates[dates.length - 1] || '',
      count: new Set(item.participants.map(row => row.studentId)).size,
      winners: item.participants.filter(row => WIN_RESULTS.includes(row.result)).length,
      finalists: item.participants.filter(row => PLACED_RESULTS.includes(row.result)).length,
    };
  });
}

/* ------------------------------------------------------------------ custom groups */

const GROUPS_KEY = 'reports.student-groups';
const STAFF = ['HOD', 'Tutor', 'Faculty'];
export const OPERATORS = [{ id: 'gte', label: 'at least' }, { id: 'lte', label: 'at most' }, { id: 'eq', label: 'exactly' }];

export function matchesRules(metrics, rules = []) {
  return rules.every(rule => {
    const value = Number(metrics[rule.metric]);
    const target = Number(rule.value);
    if (!Number.isFinite(value) || !Number.isFinite(target)) return false;
    return rule.op === 'lte' ? value <= target : rule.op === 'eq' ? value === target : value >= target;
  });
}

export function describeRules(rules = []) {
  return rules.map(rule => `${metricLabel(rule.metric)} ${OPERATORS.find(op => op.id === rule.op)?.label || 'at least'} ${rule.value}`).join(' and ');
}

export const studentGroups = {
  list() { return readDemoState(GROUPS_KEY, []); },
  save(input, actor) {
    if (!STAFF.includes(actor?.role)) throw new Error('Only the HOD, tutors and faculty can save student groups.');
    const name = String(input.name || '').trim();
    if (name.length < 2) throw new Error('Give the group a name.');
    const rules = (input.rules || []).filter(rule => rule.metric && rule.value !== '' && Number.isFinite(Number(rule.value)));
    if (!rules.length) throw new Error('Add at least one rule.');
    const rows = this.list();
    const existing = input.id ? rows.find(row => row.id === input.id) : null;
    if (existing && existing.ownerId !== actor.id && actor.role !== 'HOD') throw new Error('Only the person who created this group, or the HOD, can change it.');
    const record = {
      ...(existing || { id: `GRP-${Date.now().toString(36).toUpperCase()}`, ownerId: actor.id, ownerName: actor.name, ownerRole: actor.role, createdAt: new Date().toISOString() }),
      name, description: String(input.description || '').trim(), rules: rules.map(rule => ({ metric: rule.metric, op: rule.op || 'gte', value: Number(rule.value) })),
      updatedAt: new Date().toISOString(),
    };
    writeDemoState(GROUPS_KEY, existing ? rows.map(row => (row.id === record.id ? record : row)) : [record, ...rows]);
    return record;
  },
  remove(id, actor) {
    const rows = this.list();
    const item = rows.find(row => row.id === id);
    if (!item) return;
    if (item.ownerId !== actor?.id && actor?.role !== 'HOD') throw new Error('Only the person who created this group, or the HOD, can delete it.');
    writeDemoState(GROUPS_KEY, rows.filter(row => row.id !== id));
  },
};
