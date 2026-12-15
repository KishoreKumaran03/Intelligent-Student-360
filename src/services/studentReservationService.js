import { actorForRole, authorizationService, assertCapability } from './authorizationService';
import { readDemoState, writeDemoState } from '../utils/storage';
import { roleAssignmentService } from './roleAssignmentService';

const KEY = 'student.event-reservations';
const seedReservations = [
  { id:'EVR-2026-014', studentId:'22CS041', club:'GitHub Campus Club', event:'Open Source Project Showcase', type:'Showcase', date:'2026-10-28', time:'2:00–4:00 PM', venue:'Innovation Hall', purpose:'Student teams will present their semester open-source contributions and invite first-year students to join.', participants:68, evidence:{fileName:'open-source-showcase-proposal.pdf',title:'Open Source Project Showcase · Event Proposal',submittedAt:'2026-10-20',sections:[{heading:'Agenda',body:'Welcome and project introductions; three student team demonstrations; questions and sign-up for new contributors.'},{heading:'Space and equipment',body:'Innovation Hall, projector, presentation laptop, and 8 display tables. Setup requested from 1:30 PM.'},{heading:'Safety and supervision',body:'Faculty advisor Prof. Karthik S will supervise. Student volunteers will manage entry and equipment.'}]}, status:'Pending Approval', createdAt:'2026-10-20T10:15:00+05:30' },
  { id:'EVR-2026-015', studentId:'22CS067', club:'Your Right Club', event:'Digital Safety Awareness Workshop', type:'Workshop', date:'2026-11-03', time:'10:00 AM–12:00 PM', venue:'Seminar Room 2', purpose:'A peer-led workshop on privacy settings, phishing awareness, and responsible online participation.', participants:42, evidence:{fileName:'digital-safety-workshop-plan.pdf',title:'Digital Safety Awareness · Workshop Plan',submittedAt:'2026-10-21',sections:[{heading:'Session plan',body:'Short presentation on privacy settings, phishing examples, followed by a guided account-safety checklist.'},{heading:'Space and equipment',body:'Seminar Room 2 with projector and 6 demonstration laptops. Setup requested from 9:30 AM.'},{heading:'Safety and supervision',body:'Tutor Dr. Meera Nair will supervise. No participant accounts or personal information will be collected.'}]}, status:'Pending Approval', createdAt:'2026-10-21T14:20:00+05:30' },
  { id:'EVR-2026-011', studentId:'22CS041', club:'GitHub Campus Club', event:'Git and GitHub Starter Session', type:'Workshop', date:'2026-10-16', time:'3:00–4:30 PM', venue:'Innovation Hall', purpose:'Introductory hands-on session for students learning version control and collaborative workflows.', participants:36, evidence:{fileName:'git-starter-session-proposal.pdf',title:'Git and GitHub Starter Session · Event Proposal',submittedAt:'2026-10-08',sections:[{heading:'Agenda',body:'Introduction to version control, repository setup, and a guided collaborative commit exercise.'},{heading:'Requirements',body:'Innovation Hall, projector, and student laptop access. Faculty advisor will be present.'}]}, status:'Approved', decisionNote:'Approved for the listed date and room; student volunteers will manage setup.', reviewedBy:'Dr. Priya Nair', reviewedAt:'2026-10-10T09:30:00+05:30', createdAt:'2026-10-08T12:00:00+05:30' },
];
function allReservations() { const rows = readDemoState(KEY, seedReservations); let changed = false; const merged = rows.map(row => { const seed = seedReservations.find(item => item.id === row.id); if (seed?.evidence && !row.evidence) { changed = true; return { ...row, evidence: seed.evidence }; } return row; }); for (const seed of seedReservations) if (!merged.some(row => row.id === seed.id)) { merged.push(seed); changed = true; } if (changed) writeDemoState(KEY, merged); return merged; }
export const studentReservationService = {
  list(role, actorId) {
    if (!authorizationService.can(role, 'resource.read.self', { studentId: actorId || actorForRole(role)?.actorId }, actorId)) return [];
    const id = actorId || actorForRole(role).actorId;
    return allReservations().filter(x => x.studentId === id).map(({ id: reservationId, event, date, time, venue, purpose, participants, status, createdAt }) => ({ id: reservationId, event, date, time, venue, purpose, participants, status, createdAt }));
  },
  reviewQueue(role, actorId) {
    assertCapability(role, 'resource.review.department', { departmentId: 'CSE' }, actorId);
    return allReservations().map(x => ({ ...x })).sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  },
  create(input, role, actorId) {
    const actor = actorForRole(role, actorId);
    if (!actor || !authorizationService.can(role, 'resource.reserve.self', { studentId: actor.actorId }, actor.actorId) || !roleAssignmentService.canReserveAs(role, actor.actorId)) throw new Error('Event space reservations are available only to a student whose club secretary appointment has been approved by the HOD.');
    if (!input.event?.trim() || !input.date || !input.purpose?.trim()) throw new Error('Event, date and purpose are required.');
    const club = input.club || roleAssignmentService.secretaryClubs(role, actor.actorId)[0];
    if (!roleAssignmentService.secretaryClubs(role, actor.actorId).includes(club)) throw new Error('You can reserve space only for a club where your Secretary appointment is active.');
    const records = allReservations();
    const record = { id: `EVR-${Date.now()}`, studentId: actor.actorId, club, event: input.event.trim(), type: input.type, date: input.date, time: input.time, venue: input.venue, purpose: input.purpose.trim(), participants: Number(input.participants) || 1, evidence: input.evidence || null, status: 'Pending Approval', createdAt: new Date().toISOString() };
    writeDemoState(KEY, [record, ...records]);
    return { ...record };
  },
  decide(id, decision, note, role, actorId) {
    assertCapability(role, 'resource.review.department', { departmentId: 'CSE' }, actorId);
    if (role !== 'HOD') throw new Error('Only the HOD can review club event-space reservations.');
    if (!['Approved','Rejected'].includes(decision)) throw new Error('Choose approve or reject.');
    const records = allReservations(); const item = records.find(x => x.id === id);
    if (!item || item.status !== 'Pending Approval') throw new Error('Only pending event reservations can be reviewed.');
    const updated = { ...item, status: decision, decisionNote: note?.trim() || '', reviewedBy: 'Dr. Priya Nair', reviewedAt: new Date().toISOString() };
    writeDemoState(KEY, records.map(x => x.id === id ? updated : x)); return { ...updated };
  },
};
