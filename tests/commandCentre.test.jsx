import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HODCommandCentre, buildScorecard } from '../src/pages/AdvancedIntelligence';
import { demoDataset } from '../src/data/mock';

describe('HOD command centre', () => {
    it('computes the macro scorecard from the records in scope', () => {
        const rows = [
            { arrears: 0, attendance: 90, cia: 80, readiness: 75, mentor: 'Dr. A' },
            { arrears: 1, attendance: 70, cia: 50, readiness: 40, mentor: 'Unassigned' }
        ];
        const cases = [
            { status: 'In progress', owner: 'Dr. A', due: 'Today' },
            { status: 'Assigned', owner: '', due: 'Today' },
            { status: 'Closed', owner: '', due: '' }
        ];
        const card = Object.fromEntries(buildScorecard(rows, cases).map(item => [item.label, item.value]));
        expect(card['Students without arrears']).toBe(50);
        expect(card['Attendance compliance']).toBe(50);
        expect(card['Continuous assessment on target']).toBe(50);
        expect(card['Placement readiness']).toBe(50);
        expect(card['Mentor coverage']).toBe(50);
        expect(card['Open cases with owner and due date']).toBe(50);
    });

    it('reports no data instead of a misleading zero for an empty scope', () => {
        expect(buildScorecard([], []).every(item => item.value === null)).toBe(true);
    });

    it('renders the scorecard without the signal-to-outcome panel', () => {
        const html = renderToString(React.createElement(HODCommandCentre, { onEvidence() {}, onStudent() {}, onPage() {}, onAction() {} }));
        expect(html).toContain('Department health against targets');
        expect(html).not.toContain('From signal to verified outcome');
        expect(html).toContain('Attendance distribution');
    });

    it('ships a complete demonstration dataset', () => {
        expect(demoDataset.students).toHaveLength(56);
        expect(demoDataset.faculty.length).toBeGreaterThan(0);
        expect(new Set(demoDataset.students.map(student => student.id)).size).toBe(56);
        expect(demoDataset.opportunities.every(item => item.id)).toBe(true);
    });
});
