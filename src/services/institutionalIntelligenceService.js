import { students } from '../data/mock';
import { dataStore } from './dataStore';
import { readDemoState, writeDemoState } from '../utils/storage';
import { authorizationService } from './authorizationService';

const KEYS = {
  achievements: 'intelligence.achievements',
  resources: 'intelligence.external-resources',
  alumni: 'intelligence.alumni',
  messages: 'communication.messages',
  quickMessages: 'communication.quick-messages',
  shared: 'development.shared-opportunities',
};

const seedAchievements = [
  { id: 'ACH-001', studentId: '22CS018', title: 'Campus analytics project', category: 'Project achievement', date: '2026-08-18', organization: 'CSE Department', description: 'Built a dashboard prototype using attendance and assessment data.', recognition: 'Faculty reviewed', verified: true, source: 'Faculty review record' },
  { id: 'ACH-002', studentId: '22CS018', title: 'Women in Tech Summit paper presentation', category: 'Paper presentation', date: '2026-09-12', organization: 'External event', description: 'Presented a student development analytics paper.', recognition: 'Participation recorded', verified: false, source: 'Department event record' },
  { id: 'ACH-004', studentId: '22CS032', title: 'Inter-college hackathon finalist', category: 'Hackathon', date: '2026-08-30', organization: 'Campus Innovation Cell', description: 'Finalist in the department innovation challenge.', recognition: 'Finalist', verified: true, source: 'Faculty review record' },
  { id: 'ACH-005', studentId: '22CS041', title: 'Department project showcase', category: 'Event participation', date: '2026-09-22', organization: 'CSE Department', description: 'Presented a verified capstone project at the department showcase.', recognition: 'Presented', verified: true, source: 'Event participation register' },
  { id: 'ACH-003', studentId: '22CS067', title: 'Smart campus prototype', category: 'Hackathon achievement', date: '2026-09-05', organization: 'Campus Innovation Cell', description: 'Submitted a working backend prototype for campus services.', recognition: 'Shortlisted', verified: true, source: 'Competition submission' },
];
const seedResources = [
  { id: 'EXT-001', title: 'Web platform baseline update', publisher: 'web.dev', date: '2026-09-20', category: 'Web development', summary: 'Curated reference for modern web performance and platform capabilities.', url: 'https://web.dev/', relevance: 'Useful for frontend course examples and student project reviews.', followUp: 'Review against the current web engineering module.', sample: true },
  { id: 'EXT-002', title: 'Cloud learning resources', publisher: 'AWS Educate', date: '2026-09-15', category: 'Cloud computing', summary: 'Learning pathways and lab material for cloud foundations.', url: 'https://aws.amazon.com/education/awseducate/', relevance: 'Supports the department cloud deployment initiative.', followUp: 'Link selected labs to the Cloud Computing course.', sample: true },
  { id: 'EXT-003', title: 'OWASP Top 10', publisher: 'OWASP', date: '2025-11-01', category: 'Cybersecurity', summary: 'Industry reference for common web application security risks.', url: 'https://owasp.org/www-project-top-ten/', relevance: 'Can inform secure coding exercises and project reviews.', followUp: 'Add a security review checklist to project guidance.', sample: false },
];
const seedAlumni = [
  { id: 'AL-001', name: 'Kavya Srinivasan', graduation: '2022', organization: 'Northstar Labs', role: 'Software Engineer', contactPreference: 'Email', lastContact: '2026-08-14', interests: ['Mentoring', 'Internships'], status: 'Active' },
  { id: 'AL-002', name: 'Rahul Bose', graduation: '2021', organization: 'Meridian Analytics', role: 'Data Analyst', contactPreference: 'LinkedIn', lastContact: '2026-07-22', interests: ['Guest lecture', 'Projects'], status: 'Active' },
];
const seedMessages = [
  { id: 'MSG-001', fromRole: 'Tutor', fromId: 'tutor:meera-nair', toRole: 'Student', toId: '22CS018', subject: 'Project milestone review', body: 'Please bring the deployment evidence to our next mentoring conversation.', sentAt: '2026-10-18T10:00:00+05:30', read: false },
  { id: 'MSG-002', fromRole: 'HOD', fromId: 'hod:priya-nair', toRole: 'Faculty', toId: 'faculty:karthik-s', subject: 'Department development plan', body: 'Please review the DSA initiative success criteria before the next department review.', sentAt: '2026-10-17T14:30:00+05:30', read: true },
];
const seedQuickMessages = [
  { id: 'QM-001', label: 'Meeting reminder', body: 'Please review the meeting details before we meet.' },
  { id: 'QM-002', label: 'Document request', body: 'Please share the required document when convenient.' },
  { id: 'QM-003', label: 'Follow-up', body: 'Just following up on this item. Please let me know the current status.' },
  { id: 'QM-004', label: 'Thank you', body: 'Thank you for your support and timely response.' },
  { id: 'QM-005', label: 'Schedule discussion', body: 'Please let me know a suitable time for a brief discussion.' },
  { id: 'QM-006', label: 'Action reminder', body: 'Please complete this action before the next review.' },
];
const seedShared = [
  { id: 'SHARE-001', opportunity: 'Software Engineering Intern', sharedBy: 'tutor:meera-nair', sharedWith: ['22CS018', '22CS032'], note: 'Your project and Python evidence make this worth reviewing.', sharedAt: '2026-10-19' },
];
const read = (key, fallback) => readDemoState(key, fallback);
const save = (key, value) => writeDemoState(key, value);
const actorName = { HOD: 'Dr. Priya Nair', Tutor: 'Dr. Meera Nair', Faculty: 'Prof. Karthik S', Office: 'Department Office' };

function importedAchievement(student, text, index) {
  const dated = /^(.*?)\s*\((\d{4}-\d{2}-\d{2})\)\s*$/.exec(text);
  const title = (dated ? dated[1] : text).trim();
  const category = /paper/i.test(title) ? 'Paper presentation' : /hackathon/i.test(title) ? 'Hackathon' : /project|showcase/i.test(title) ? 'Project achievement' : /summit|speaker|contest|challenge|competition|ctf|club|winner|finalist/i.test(title) ? 'Event participation' : 'Recognition';
  return { id: `${student.id}-record-${index + 1}`, studentId: student.id, title, category, date: dated ? dated[2] : '', organization: 'Institutional student record', description: 'Recorded by the department in the student register.', recognition: 'Department record', verified: true, source: 'Data collection workbook' };
}

export const institutionalIntelligenceService = {
  /** Achievements recorded in the app plus those supplied in the Students sheet of the data workbook. */
  achievements(studentId) {
    const stored = read(KEYS.achievements, seedAchievements);
    const imported = students.flatMap(student => (student.achievements || []).map((text, index) => importedAchievement(student, text, index))).filter(item => !stored.some(row => row.id === item.id));
    return [...stored, ...imported].filter(item => !studentId || item.studentId === studentId);
  },
  addAchievement(input, role, studentId) {
    if (!['Tutor', 'Faculty', 'HOD', 'Office'].includes(role)) throw new Error('Only department-authorized staff can add development evidence.');
    if (!input.title?.trim() || !input.description?.trim()) throw new Error('Title and description are required.');
    const rows = read(KEYS.achievements, seedAchievements);
    const item = { id: `ACH-${Date.now()}`, studentId: studentId || input.studentId, title: input.title.trim(), category: input.category || 'Achievement', date: input.date || new Date().toISOString().slice(0, 10), organization: input.organization || 'Local demo record', description: input.description.trim(), recognition: input.recognition || 'Submitted for review', verified: true, source: `${actorName[role]} review` };
    save(KEYS.achievements, [item, ...rows]);
    return item;
  },
  resources() { return read(KEYS.resources, seedResources); },
  updateResource(id, patch, role) {
    if (!['HOD', 'Faculty', 'Tutor', 'Office'].includes(role)) throw new Error('Only authorized staff can update resource review state.');
    const rows = read(KEYS.resources, seedResources);
    const item = rows.find(resource => resource.id === id);
    if (!item) throw new Error('External resource was not found.');
    const updated = { ...item, ...patch };
    save(KEYS.resources, rows.map(resource => resource.id === id ? updated : resource));
    return updated;
  },
  /** Alumni from the shared database (Alumni sheet) with any engagement actions recorded in the app. */
  alumni() {
    const stored = read(KEYS.alumni, seedAlumni);
    const records = dataStore.getAlumni();
    if (!records.length) return stored;
    return records.map(row => {
      const local = stored.find(item => item.id === row.id) || {};
      return { ...local, id: row.id, name: row.name, graduation: row.graduation, organization: row.organization, role: row.role, interests: row.interests || [], lastContact: local.lastContact || row.lastContact, status: row.status, program: row.program, contactPreference: row.contactPreference, engagementHistory: local.engagementHistory || (row.engagementHistory || []).map(entry => ({ action: entry, note: '', at: '', by: 'Imported record' })) };
    });
  },
  addAlumniAction(id, action, note, role) {
    if (!['HOD', 'Office'].includes(role)) throw new Error('Only HOD or Office staff can record alumni engagement actions.');
    if (!note?.trim()) throw new Error('Add a note for the alumni engagement action.');
    const rows = read(KEYS.alumni, seedAlumni);
    const item = this.alumni().find(alumnus => alumnus.id === id);
    if (!item) throw new Error('Alumni record was not found.');
    const updated = { ...item, lastAction: action, lastActionNote: note.trim(), lastActionAt: new Date().toISOString(), engagementHistory: [...(item.engagementHistory || []), { action, note: note.trim(), at: new Date().toISOString(), by: actorName[role] }] };
    save(KEYS.alumni, rows.some(alumnus => alumnus.id === id) ? rows.map(alumnus => alumnus.id === id ? updated : alumnus) : [...rows, updated]);
    return updated;
  },
  messages(role, actorId) { return read(KEYS.messages, seedMessages).filter(message => message.fromRole === role || message.toRole === role || message.fromId === actorId || message.toId === actorId); },
  quickMessages() { return read(KEYS.quickMessages, seedQuickMessages); },
  updateQuickMessage(id, body) {
    if (!body?.trim()) throw new Error('Quick message cannot be empty.');
    const rows = read(KEYS.quickMessages, seedQuickMessages);
    if (!rows.some(message => message.id === id)) throw new Error('Quick message was not found.');
    const updated = rows.map(message => message.id === id ? { ...message, body: body.trim() } : message);
    save(KEYS.quickMessages, updated);
    return updated.find(message => message.id === id);
  },
  sendMessage(input, role, actorId) {
    if (!input.toId || !input.body?.trim()) throw new Error('Recipient and message body are required.');
    if (role === 'Student' && input.toRole === 'HOD' && !authorizationService.canStudentContactHOD(actorId)) throw new Error('Only students with an approved Secretary or Joint Secretary role may contact the HOD directly.');
    if (role === 'Student' && input.toRole !== 'Tutor' && input.toRole !== 'Faculty' && input.toRole !== 'HOD') throw new Error('Students may contact only their assigned Tutor, Faculty, or authorized HOD channel.');
    if (role === 'Student' && input.toRole === 'Tutor') {
      const student = students.find(item => item.id === actorId);
      if (!student || input.toId !== 'tutor:meera-nair' || student.mentor !== 'Dr. Meera Nair') throw new Error('Students may contact only their assigned Tutor.');
    }
    if ((role === 'Tutor' || role === 'Faculty') && !['Student', 'HOD'].includes(input.toRole)) throw new Error('Tutor and Faculty communication must remain within the HOD, Faculty/Tutor, and Student workflow.');
    const rows = read(KEYS.messages, seedMessages);
    const item = { id: `MSG-${Date.now()}`, fromRole: role, fromId: actorId, toRole: input.toRole, toId: input.toId, subject: input.subject?.trim() || 'Institutional message', body: input.body.trim(), sentAt: new Date().toISOString(), read: false };
    save(KEYS.messages, [item, ...rows]);
    return item;
  },
  sharedOpportunities(studentId) { return read(KEYS.shared, seedShared).filter(item => !studentId || item.sharedWith.includes(studentId)); },
  shareOpportunity(opportunity, studentIds, note, role, actorId) {
    if (!['Tutor', 'Faculty', 'HOD'].includes(role)) throw new Error('Only assigned staff can share opportunities with students.');
    if (!opportunity || !studentIds?.length) throw new Error('Choose an opportunity and at least one student.');
    const rows = read(KEYS.shared, seedShared);
    const item = { id: `SHARE-${Date.now()}`, opportunity: opportunity.name, sharedBy: actorId, sharedWith: studentIds, note: note?.trim() || 'Please review this opportunity against your development goals.', sharedAt: new Date().toISOString().slice(0, 10) };
    save(KEYS.shared, [item, ...rows]);
    return item;
  },
  classAcademicRecords(section) {
    return students.filter(student => !section || student.section === section).map(student => ({ id: student.id, name: student.name, section: student.section, cgpa: student.cgpa, attendance: student.attendance, assessment: student.cia, status: student.status, assessments: [{ course: 'CS302 · Database Systems', score: Math.max(0, student.cia - 3), max: 100 }, { course: 'CS304 · Computer Networks', score: Math.min(100, student.cia + 5), max: 100 }], attendanceRecords: [{ course: 'CS302 · Database Systems', present: Math.round(student.attendance * 0.9), held: 20 }, { course: 'CS304 · Computer Networks', present: Math.round(student.attendance * 0.95), held: 20 }] }));
  },
  classAcademicSummary(section) {
    const cohort = students.filter(student => !section || student.section === section);
    const average = key => cohort.length ? cohort.reduce((sum, student) => sum + student[key], 0) / cohort.length : 0;
    const counts = {
      belowAttendance: cohort.filter(student => student.attendance < 75).length,
      belowCgpa: cohort.filter(student => student.cgpa < 8).length,
      weakAssessment: cohort.filter(student => student.cia < 60).length,
      arrears: cohort.filter(student => student.arrears > 0).length,
      onTrack: cohort.filter(student => student.status === 'On track').length,
    };
    const gaps = Object.entries(cohort.flatMap(student => student.gaps || []).reduce((result, gap) => ({ ...result, [gap]: (result[gap] || 0) + 1 }), {}))
      .sort(([, left], [, right]) => right - left).map(([name, count]) => ({ name, count }));
    const skillCoverage = Object.entries(cohort.flatMap(student => student.skills || []).reduce((result, skill) => ({ ...result, [skill]: (result[skill] || 0) + 1 }), {}))
      .sort(([, left], [, right]) => right - left).slice(0, 6).map(([name, count]) => ({ name, count }));
    return {
      section, cohortSize: cohort.length, averages: { cgpa: average('cgpa'), attendance: average('attendance'), assessment: average('cia'), readiness: average('readiness') },
      counts, gaps, skillCoverage,
      topProjects: [
        { title: 'Campus analytics and student-services solutions', evidence: Math.max(1, Math.round(cohort.length * 0.35)), status: 'Most represented project theme' },
        { title: 'Machine learning and data analysis projects', evidence: Math.max(1, Math.round(cohort.length * 0.28)), status: 'Strong technical theme' },
        { title: 'Web applications and department platforms', evidence: Math.max(1, Math.round(cohort.length * 0.24)), status: 'Active project theme' },
      ],
    };
  },
};
