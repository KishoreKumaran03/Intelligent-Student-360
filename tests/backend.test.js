import { describe, expect, it } from 'vitest';
import { mergeState, studentStatus } from '../backend/db.js';
import { meetsEligibility, parseWorkbook, SAMPLE_WORKBOOK, toDataset } from '../backend/importWorkbook.js';

describe('shared state merge', () => {
    const base = [{ id: 'A', status: 'Requested' }, { id: 'B', status: 'Requested' }];

    it('keeps both people\'s new records when two writes race', () => {
        const student = [{ id: 'C', status: 'Requested' }, ...base];      // a student adds a booking
        const hod = [{ ...base[0], status: 'Approved' }, base[1]];        // meanwhile the HOD approves A
        const merged = mergeState(base, student, hod);
        expect(merged.map(item => item.id)).toEqual(['C', 'A', 'B']);
        expect(merged.find(item => item.id === 'A').status).toBe('Approved');
    });

    it('applies deletions and updates against the latest server copy', () => {
        const mine = [{ id: 'A', status: 'Cancelled' }];                 // I cancel A and remove B
        const theirs = [...base, { id: 'D', status: 'Requested' }];       // someone else added D
        expect(mergeState(base, mine, theirs)).toEqual([{ id: 'A', status: 'Cancelled' }, { id: 'D', status: 'Requested' }]);
    });

    it('falls back to last write wins for values that are not record lists', () => {
        expect(mergeState({ a: 1 }, { a: 2 }, { a: 3 })).toEqual({ a: 2 });
        expect(mergeState(['x'], ['y'], ['z'])).toEqual(['y']);
    });
});

describe('student status rule', () => {
    it('flags arrears and low attendance', () => {
        expect(studentStatus({ attendance: 90, cia: 80, arrears: 0 })).toBe('On track');
        expect(studentStatus({ attendance: 72, cia: 80, arrears: 0 })).toBe('Needs attention');
        expect(studentStatus({ attendance: 90, cia: 80, arrears: 2 })).toBe('High priority');
    });
});

describe('data collection workbook import', () => {
    it('reads the sample workbook with no validation errors and links every reference', async () => {
        const parsed = await parseWorkbook(SAMPLE_WORKBOOK);
        expect(parsed.errors).toEqual([]);
        const dataset = toDataset(parsed);
        expect(dataset.students).toHaveLength(56);
        expect(dataset.faculty).toHaveLength(8);
        expect(dataset.resources.map(item => item.id)).toEqual(expect.arrayContaining(['innovation-lab-2', 'systems-lab-a']));
        const ids = new Set(dataset.students.map(student => student.id));
        expect(dataset.attendance.every(row => ids.has(row.studentId) && row.sessionsPresent <= row.sessionsHeld)).toBe(true);
        expect(dataset.assessments.every(row => ids.has(row.studentId) && row.mark >= 0 && row.mark <= row.maxMark)).toBe(true);
        expect(dataset.applications.every(row => ids.has(row.studentId))).toBe(true);
        const tutors = new Set(dataset.faculty.map(person => person.name));
        expect(dataset.students.every(student => tutors.has(student.mentor))).toBe(true);
        expect(dataset.students[0].section).toMatch(/^CSE · [AB]$/);
    });

    it('evaluates eligibility text', () => {
        const student = { cgpa: 8.1, arrears: 0, semester: 7, attendance: 80 };
        expect(meetsEligibility(student, 'CGPA >= 7.5; no active arrears')).toBe(true);
        expect(meetsEligibility({ ...student, arrears: 1 }, 'CGPA >= 7.5; no active arrears')).toBe(false);
        expect(meetsEligibility({ ...student, semester: 5 }, 'Semester >= 7')).toBe(false);
    });
});

describe('access scope follows the records, not a programme title', () => {
    it('keeps a department student in the HOD scope whatever the programme is called', async () => {
        const { students } = await import('../src/data/mock');
        const { studentAccessService } = await import('../src/services/studentAccessService');
        const before = studentAccessService.list('HOD').length;
        students.push({ ...students[0], id: '26CS999', name: 'Scope Check', program: 'B.E. Computer Science and Engineering', section: 'CSE · A', mentor: 'Dr. Meera Nair' });
        try {
            expect(studentAccessService.list('HOD').length).toBe(before + 1);
            expect(studentAccessService.canRead('Tutor', '26CS999')).toBe(true);   // mentee of the tutor persona, added after start-up
            expect(studentAccessService.canRead('Faculty', '26CS999')).toBe(false); // not in the faculty persona's section
        } finally {
            students.pop();
        }
    });
});
