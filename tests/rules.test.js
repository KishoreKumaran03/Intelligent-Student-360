import { describe, expect, it } from 'vitest';
import { actorIdFor, canSeeActivity, checkStateWrite } from '../backend/rules.js';

const hod = { id: 'u1', role: 'HOD', name: 'Dr. Priya Nair' };
const faculty = { id: 'u2', role: 'Faculty', name: 'Prof. Karthik S' };
const student = { id: 'u3', role: 'Student', name: 'Nila Krishnan', institutionId: '22CS009' };
const tutor = { id: 'u4', role: 'Tutor', name: 'Dr. Meera Nair' };
const roles = [{ id: 'ROLE-105', personType: 'Faculty', personId: 'faculty:karthik-s', personName: 'Prof. Karthik S', assignment: 'Department Meeting Recorder', status: 'Approved' }];
const lookup = async () => roles;
const write = (key, user, before, after) => checkStateWrite({ key, user, before, after, lookup });

describe('server role rules', () => {
  const request = { id: 'ROLE-1', personType: 'Student', personId: '22CS009', personName: 'Nila Krishnan', assignment: 'Secretary', group: 'GitHub Campus Club', status: 'Pending HOD approval', approvedBy: '' };

  it('maps accounts to the ids the workspace uses', () => {
    expect(actorIdFor(student)).toBe('22CS009');
    expect(actorIdFor(faculty)).toBe('faculty:karthik-s');
    expect(actorIdFor(tutor)).toBe('tutor:meera-nair');
  });

  it('lets a student request a role but not approve it', async () => {
    const result = await write('institution.role-assignments', student, [], [request]);
    expect(result.activity[0].text).toBe('Nila Krishnan submitted role request Secretary · GitHub Campus Club');
    await expect(write('institution.role-assignments', student, [request], [{ ...request, status: 'Approved' }])).rejects.toThrow(/Only staff|only/);
    await expect(write('institution.role-assignments', student, [], [{ ...request, personId: '22CS010' }])).rejects.toThrow(/about yourself/);
  });

  it('lets the HOD approve and records the real approver', async () => {
    const result = await write('institution.role-assignments', hod, [request], [{ ...request, status: 'Approved', approvedBy: 'someone else' }]);
    expect(result.value[0].approvedBy).toBe('Dr. Priya Nair');
    expect(result.activity[0].text).toBe('Dr. Priya Nair approved role request Secretary · GitHub Campus Club for Nila Krishnan');
  });

  it('keeps faculty and tutors out of role decisions', async () => {
    await expect(write('institution.role-assignments', faculty, [request], [{ ...request, status: 'Approved' }])).rejects.toThrow(/Only the HOD/);
  });

  it('lets only the approved recorder enter minutes, and only the HOD approve them', async () => {
    const meeting = { id: 'FM-1', title: 'Board review', recorderRole: 'Faculty', recorderId: 'faculty:karthik-s', status: 'Draft' };
    const ok = await write('department.formal-meetings', faculty, [meeting], [{ ...meeting, status: 'Submitted for HOD review' }]);
    expect(ok.activity[0].text).toBe('Prof. Karthik S submitted minutes for formal meeting Board review');
    await expect(write('department.formal-meetings', faculty, [meeting], [{ ...meeting, status: 'Approved' }])).rejects.toThrow(/Only the HOD/);
    await expect(write('department.formal-meetings', tutor, [meeting], [{ ...meeting, status: 'Minutes recorded' }])).rejects.toThrow(/Recorder/);
    await expect(write('department.formal-meetings', student, [meeting], [{ ...meeting, status: 'Minutes recorded' }])).rejects.toThrow(/staff/);
  });

  it('keeps bookings with the student and decisions with the HOD', async () => {
    const booking = { id: 'LAB-1', studentId: '22CS009', studentName: 'Nila Krishnan', resourceName: 'AI Lab', date: '2026-12-02', status: 'Requested' };
    await write('resource.reservations', student, [], [booking]);
    await expect(write('resource.reservations', student, [], [{ ...booking, status: 'Approved' }])).rejects.toThrow(/wait for the HOD/);
    await expect(write('resource.reservations', tutor, [booking], [{ ...booking, status: 'Approved' }])).rejects.toThrow(/Only the HOD/);
    const cancelled = await write('resource.reservations', student, [booking], [{ ...booking, status: 'Cancelled' }]);
    expect(cancelled.activity[0].text).toMatch(/^Nila Krishnan cancelled lab booking AI Lab/);
  });

  it('keeps notifications and the audit trail tamper-proof', async () => {
    const note = { id: 'N1', title: 'Hi', message: 'x', readAt: null };
    await write('notifications', student, [note], [{ ...note, readAt: '2026-11-29T10:00:00Z' }]);
    await expect(write('notifications', student, [note], [{ ...note, title: 'Changed' }])).rejects.toThrow(/cannot be edited/);
    await expect(write('workflow.audit', hod, [{ id: 'A1' }], [])).rejects.toThrow(/append-only/);
  });

  it('stops students writing other students\' documents', async () => {
    await expect(write('journey.achievements.22CS010', student, undefined, [])).rejects.toThrow(/your own/);
    await write('journey.achievements.22CS009', student, undefined, [{ id: 'X', studentId: '22CS009' }]);
  });

  it('shows students only activity about themselves', () => {
    expect(canSeeActivity({ userId: 'u1', subject: '22CS009' }, student)).toBe(true);
    expect(canSeeActivity({ userId: 'u1', subject: '22CS010' }, student)).toBe(false);
    expect(canSeeActivity({ userId: 'u1', subject: '22CS010' }, tutor)).toBe(true);
  });
});
