import { meetings, requests } from '../data/mock';
import { authorizationService, demoActors } from './authorizationService';
import { readDemoState, writeDemoState } from '../utils/storage';

const KEYS = {
  requests: 'office.administration.requests',
  tasks: 'office.administration.tasks',
  activity: 'office.administration.activity',
};

const seedRequests = requests.slice(0, 8).map((item, index) => ({
  id: item.id || `ADM-REQ-${index + 1}`,
  category: item.type.includes('event') || item.type.includes('OD') ? 'Event coordination' : item.type.includes('Attendance') ? 'Record correction' : 'Administrative request',
  title: item.reason || item.type,
  requester: item.who,
  submittedOn: item.date,
  deadline: `2026-10-${22 + index}`,
  status: index === 0 ? 'Awaiting Information' : index < 3 ? 'Initial Review' : index === 3 ? 'Awaiting HOD Decision' : 'In Progress',
  priority: index < 2 ? 'High' : 'Medium',
  owner: 'Department Office',
  nextAction: index === 0 ? 'Request the missing supporting document.' : index === 3 ? 'Forward verified details to the HOD.' : 'Verify the submitted details.',
  notes: [],
  history: [{ action: 'Request submitted', at: item.date || '2026-10-18', actor: item.who }],
}));

const seedTasks = [
  { id: 'ADM-TASK-001', title: 'Verify attendance correction records', category: 'Record correction', description: 'Check supporting documents for the pending attendance corrections.', owner: 'Department Office', createdOn: '2026-10-18', dueDate: '2026-10-22', priority: 'High', status: 'In Progress', relatedId: 'REQ-091', completionNote: '' },
  { id: 'ADM-TASK-002', title: 'Prepare next department meeting logistics', category: 'Meeting arrangements', description: 'Confirm room, participant list, and agenda references.', owner: 'Department Office', createdOn: '2026-10-19', dueDate: '2026-10-24', priority: 'Medium', status: 'Not Started', relatedId: 'DM-2026-014', completionNote: '' },
  { id: 'ADM-TASK-003', title: 'Resolve invalid attendance import rows', category: 'Data correction', description: 'Review invalid and duplicate rows from the latest local import.', owner: 'Department Office', createdOn: '2026-10-10', dueDate: '2026-10-16', priority: 'High', status: 'Not Started', relatedId: 'IMPORT-LOCAL-001', completionNote: '' },
  { id: 'ADM-TASK-004', title: 'Distribute assessment deadline notice', category: 'Instruction distribution', description: 'Coordinate distribution after authorized review.', owner: 'Department Office', createdOn: '2026-10-20', dueDate: '2026-10-27', priority: 'Medium', status: 'Awaiting External Decision', relatedId: 'INSTRUCTION-001', completionNote: '' },
];

const seedActivity = [
  { id: 'ADM-ACT-001', action: 'Request submitted', record: 'REQ-091', actor: 'Student workflow', at: '2026-10-18T09:30:00+05:30', note: 'Attendance correction request entered.' },
  { id: 'ADM-ACT-002', action: 'Minutes submitted for review', record: 'DM-2026-014', actor: 'Designated recorder', at: '2026-10-18T14:30:00+05:30', note: 'Available for HOD review.' },
  { id: 'ADM-ACT-003', action: 'Import requires review', record: 'IMPORT-LOCAL-001', actor: 'Department Office', at: '2026-10-20T11:00:00+05:30', note: 'Invalid and duplicate rows retained for correction.' },
];

const operationalDomains = [
  { id: 'governance', title: 'Executive & governance', description: 'Institutional records, policy execution, statutory documentation, legal coordination, and leadership follow-up.', work: ['Registrar records', 'Policy and compliance files', 'Governance meeting documentation'] },
  { id: 'student-lifecycle', title: 'Student lifecycle & academic support', description: 'Admissions, eligibility verification, registration, timetables, examinations, results, transcripts, and certificates.', work: ['Admissions and enquiries', 'Academic records and schedules', 'Examination and evaluation support'] },
  { id: 'finance', title: 'Finance, accounts & aid', description: 'Fees, payroll coordination, invoices, budgets, audits, scholarships, concessions, and student financial support.', work: ['Fee and payment records', 'Scholarship and aid cases', 'Budget and audit documentation'] },
  { id: 'procurement', title: 'Procurement & stores', description: 'Purchasing, vendor documentation, equipment requests, stock registers, and institutional inventory.', work: ['Purchase requests', 'Vendor and invoice records', 'Lab, IT, and classroom inventory'] },
  { id: 'people-campus', title: 'HR, estate & campus operations', description: 'Non-teaching staff administration, leave records, facilities, classrooms, sanitation, security, utilities, and hostel coordination.', work: ['Staff service records', 'Facilities and maintenance', 'Campus resource allocation'] },
  { id: 'it', title: 'IT administration', description: 'Campus connectivity, Wi-Fi, accounts, learning systems, administrative software, and access coordination.', work: ['Account and access requests', 'Network and service incidents', 'LMS and application support'] },
  { id: 'quality', title: 'Accreditation & quality assurance', description: 'Affiliation, regulatory, accreditation, ranking, evidence, and institutional reporting documentation.', work: ['Evidence collection', 'Compliance submissions', 'Quality and ranking data'] },
  { id: 'communications', title: 'External liaison & communications', description: 'Official notices, press coordination, institutional events, ceremonies, website updates, and external correspondence.', work: ['Approved announcements', 'Institutional events', 'Public and university liaison'] },
];

function assertOffice() {
  if (!authorizationService.can('Office', 'dashboard.view.office', { domain: 'records' }, demoActors.Office.actorId)) {
    throw new Error('Office administration access is unavailable for this role.');
  }
}

function saveActivity(action, record, note) {
  const rows = readDemoState(KEYS.activity, seedActivity);
  const item = { id: `ADM-ACT-${Date.now()}`, action, record, actor: 'Department Office', at: new Date().toISOString(), note };
  writeDemoState(KEYS.activity, [item, ...rows]);
  return item;
}

export const officeAdministrationService = {
  operationalDomains() { assertOffice(); return operationalDomains; },
  requests() { assertOffice(); return readDemoState(KEYS.requests, seedRequests); },
  tasks() { assertOffice(); return readDemoState(KEYS.tasks, seedTasks); },
  activity() { assertOffice(); return readDemoState(KEYS.activity, seedActivity); },
  meetings() { assertOffice(); return meetings.map((item, index) => ({ id: `MEETING-${index + 1}`, title: item.title, date: item.date, details: item.meta, category: 'Department meeting', status: 'Scheduled' })); },
  processRequest(id, action, note = '') {
    assertOffice();
    const rows = readDemoState(KEYS.requests, seedRequests);
    const item = rows.find(row => row.id === id);
    if (!item) throw new Error('Administrative request was not found.');
    const transitions = { verify: 'Ready for Decision', information: 'Awaiting Information', forward: 'Awaiting HOD Decision', complete: 'Completed' };
    const status = transitions[action];
    if (!status) throw new Error('Unsupported administrative request action.');
    if (!note.trim() && action !== 'verify') throw new Error('Add an administrative note before updating this request.');
    const updated = { ...item, status, notes: [...item.notes, note.trim()].filter(Boolean), nextAction: status === 'Awaiting HOD Decision' ? 'Await HOD decision.' : status === 'Awaiting Information' ? 'Wait for the requester to provide information.' : 'Continue administrative processing.', history: [...item.history, { action: status, at: new Date().toISOString(), actor: 'Department Office', note: note.trim() }] };
    writeDemoState(KEYS.requests, rows.map(row => row.id === id ? updated : row));
    saveActivity(`Request ${status.toLowerCase()}`, id, note.trim() || 'Administrative verification completed.');
    return updated;
  },
  updateTask(id, patch) {
    assertOffice();
    const rows = readDemoState(KEYS.tasks, seedTasks);
    const item = rows.find(row => row.id === id);
    if (!item) throw new Error('Administrative task was not found.');
    const updated = { ...item, ...patch };
    writeDemoState(KEYS.tasks, rows.map(row => row.id === id ? updated : row));
    if (patch.status === 'Completed') saveActivity('Administrative task completed', id, patch.completionNote || '');
    return updated;
  },
  addTask(input) {
    assertOffice();
    if (!input.title?.trim() || !input.dueDate) throw new Error('Task title and due date are required.');
    const rows = readDemoState(KEYS.tasks, seedTasks);
    const item = { id: `ADM-TASK-${Date.now()}`, title: input.title.trim(), category: input.category || 'Administrative follow-up', description: input.description?.trim() || '', owner: 'Department Office', createdOn: new Date().toISOString().slice(0, 10), dueDate: input.dueDate, priority: input.priority || 'Medium', status: 'Not Started', relatedId: input.relatedId || '', completionNote: '' };
    writeDemoState(KEYS.tasks, [item, ...rows]);
    saveActivity('Administrative task created', item.id, item.title);
    return item;
  },
};
