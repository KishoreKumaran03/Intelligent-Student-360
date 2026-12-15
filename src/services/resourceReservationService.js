import { students } from '../data/mock';
import { actorForRole, assertCapability } from './authorizationService';
import { readDemoState, writeDemoState } from '../utils/storage';
import { dataStore } from './dataStore';
const KEY = 'resource.reservations';
const seededReservations = [
    { id: 'LAB-DEMO-021', resourceId: 'innovation-lab-2', resourceName: 'Innovation Lab 2', studentId: '22CS041', studentName: 'Aarav Menon', date: '2026-10-29', slot: '2:00–4:00 PM', purpose: 'GitHub Campus Club project showcase setup and live demonstrations.', status: 'Requested', createdAt: '2026-10-20T11:00:00+05:30' },
    { id: 'LAB-DEMO-022', resourceId: 'systems-lab-a', resourceName: 'Systems Lab A', studentId: '22CS067', studentName: 'Ishaan Kumar', date: '2026-11-04', slot: '10:00 AM–12:00 PM', purpose: 'Your Right Club digital safety workshop with a guided security lab exercise.', status: 'Requested', createdAt: '2026-10-21T15:10:00+05:30' },
    { id: 'LAB-DEMO-018', resourceId: 'systems-lab-a', resourceName: 'Systems Lab A', studentId: '22CS041', studentName: 'Aarav Menon', date: '2026-10-14', slot: '2:00–4:00 PM', purpose: 'Club coding practice session.', status: 'Approved', decisionNote: 'Approved; leave the workstations reset for the next class.', createdAt: '2026-10-07T13:20:00+05:30' },
];
export const labResources = [
    { id: 'innovation-lab-2', name: 'Innovation Lab 2', seats: 72, owner: 'CSE Department', available: true, features: 'Workstations · projector · Linux' },
    { id: 'systems-lab-a', name: 'Systems Lab A', seats: 64, owner: 'CSE Department', available: true, features: 'Workstations · network lab' },
    { id: 'central-lab-1', name: 'Central Lab 1', seats: 90, owner: 'Central Facilities', available: false, features: 'Reserved · CS305 practical' },
];
// Labs and rooms come from the shared database (Lab & Resource Information sheet) when loaded;
// the list above is the fallback. The array is refilled in place so existing imports stay live.
const fallbackResources = labResources.map(item => ({ ...item }));
function refreshResources() {
    const rows = dataStore.getResources();
    const next = rows.length ? rows.map(row => ({ id: row.id, name: row.name, seats: row.capacity ?? row.seats ?? 0, owner: row.department || row.owner || 'Department', available: row.available ?? !/reserved|unavailable|closed|maintenance/i.test(row.availability || ''), features: [row.type, row.location, row.availability].filter(Boolean).join(' · ') || row.features || '' })) : fallbackResources;
    labResources.splice(0, labResources.length, ...next);
}
refreshResources();
dataStore.subscribe(refreshResources);
function all() { const rows = readDemoState(KEY, seededReservations); const additions = seededReservations.filter(item => !rows.some(row => row.id === item.id)); if (!additions.length) return rows; const merged = [...rows, ...additions]; writeDemoState(KEY, merged); return merged; }
export const resourceReservationService = {
    resources: labResources,
    list(role, actorId) {
        const records = all();
        if (role === 'Student') {
            const actor = actorForRole(role, actorId);
            assertCapability(role, 'resource.read.self', { studentId: actor.actorId }, actorId);
            return records.filter(item => item.studentId === actor.actorId);
        }
        if (role === 'HOD') {
            assertCapability(role, 'resource.review.department', { departmentId: 'CSE' }, actorId);
            return records;
        }
        if (role === 'Office') {
            assertCapability(role, 'resource.manage.office', { domain: 'resources' }, actorId);
            return records;
        }
        throw new Error(`Forbidden: ${role} cannot view resource reservations.`);
    },
    request(input, role, actorId) {
        const actor = actorForRole(role, actorId);
        assertCapability(role, 'resource.reserve.self', { studentId: actor.actorId }, actorId);
        if (role !== 'Student')
            throw new Error('Only students can request a lab reservation.');
        const student = students.find(item => item.id === actor.actorId);
        const resource = labResources.find(item => item.id === input.resourceId);
        if (!student || !resource)
            throw new Error('Choose a valid lab and student profile.');
        if (!resource.available)
            throw new Error('This lab is already reserved for the selected period.');
        if (!input.date || !input.slot || !input.purpose.trim())
            throw new Error('Date, time, and purpose are required.');
        if (all().some(item => item.resourceId === resource.id && item.date === input.date && item.slot === input.slot && ['Requested', 'Approved', 'Confirmed'].includes(item.status)))
            throw new Error('That lab and time slot already has a booking. Choose another available slot.');
        const reservation = { id: `LAB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, resourceId: resource.id, resourceName: resource.name, studentId: student.id, studentName: student.name, date: input.date, slot: input.slot, purpose: input.purpose.trim(), status: 'Requested', createdAt: new Date().toISOString() };
        writeDemoState(KEY, [reservation, ...all()]);
        return reservation;
    },
    decide(id, decision, note, role, actorId) {
        assertCapability(role, 'resource.review.department', { departmentId: 'CSE' }, actorId);
        if (role !== 'HOD')
            throw new Error('Only the HOD can review department lab reservations.');
        if (!note.trim())
            throw new Error('Add a decision rationale.');
        const records = all();
        const reservation = records.find(item => item.id === id);
        if (!reservation)
            throw new Error('Reservation was not found.');
        if (reservation.status !== 'Requested')
            throw new Error('This reservation has already been reviewed.');
        const updated = { ...reservation, status: decision, decisionNote: note.trim() };
        writeDemoState(KEY, records.map(item => item.id === id ? updated : item));
        return updated;
    },
    cancel(id, role, actorId) {
        const actor = actorForRole(role, actorId);
        assertCapability(role, 'resource.reserve.self', { studentId: actor.actorId }, actorId);
        const records = all();
        const reservation = records.find(item => item.id === id && item.studentId === actor.actorId);
        if (!reservation || reservation.status !== 'Requested')
            throw new Error('Only your pending reservation can be cancelled.');
        const updated = { ...reservation, status: 'Cancelled' };
        writeDemoState(KEY, records.map(item => item.id === id ? updated : item));
        return updated;
    },
};
