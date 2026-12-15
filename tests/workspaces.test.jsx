import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ClubSpaceRequestsWorkspace, { findVenueClashes } from '../src/pages/ClubApprovals';
import EventsWorkspace from '../src/pages/EventsHub';
import { MeetingsWorkspace, RequestsWorkspace } from '../src/pages/QueueWorkspaces';

const render = (Component, props) => renderToString(React.createElement(Component, { onAction() {}, onEvidence() {}, ...props }));

describe('record workspaces', () => {
    it('flags requests that share a venue and date, ignoring rejected ones', () => {
        const rows = [
            { id: 'A', venue: 'Hall', date: '2026-11-03', status: 'Pending Approval' },
            { id: 'B', venue: 'Hall', date: '2026-11-03', status: 'Approved' },
            { id: 'C', venue: 'Hall', date: '2026-11-03', status: 'Rejected' },
            { id: 'D', venue: 'Lab', date: '2026-11-03', status: 'Approved' }
        ];
        expect(findVenueClashes(rows)).toEqual({ A: ['B'], B: ['A'] });
        expect(findVenueClashes([rows[0], rows[2]])).toEqual({});
    });

    it('renders the club approvals queue with summary tiles and decision controls', () => {
        const html = render(ClubSpaceRequestsWorkspace);
        expect(html).toContain('Awaiting decision');
        expect(html).toContain('Venue clashes');
        expect(html).toContain('Export CSV');
        expect(html).toContain('Approve with note');
    });

    it('renders requests, meetings and events for each role without garbled separators', () => {
        for (const role of ['HOD', 'Tutor', 'Faculty', 'Student', 'Office']) {
            const html = [render(RequestsWorkspace, { role }), render(MeetingsWorkspace, { role }), render(EventsWorkspace, { role })].join('');
            expect(html).toContain('kit-stat');
            expect(html).not.toMatch(/\w \? \w/);
        }
    });
});

describe('converted record pages', () => {
    it('renders every converted workspace with the shared kit', async () => {
        const records = await import('../src/pages/RecordWorkspaces');
        const people = await import('../src/pages/PeopleWorkspaces');
        const department = await import('../src/pages/DepartmentWorkspaces');
        const { students } = await import('../src/data/mock');
        const noop = () => {};
        const pages = [
            [records.AchievementsWorkspace, { role: 'HOD' }],
            [records.ExternalIntelligenceWorkspace, { role: 'HOD' }],
            [records.PlacementMatchesWorkspace, { role: 'HOD' }],
            [records.MessagesWorkspace, { role: 'HOD' }],
            [records.MessagesWorkspace, { role: 'Student' }],
            [records.SharedOpportunitiesWorkspace, { role: 'Tutor' }],
            [records.SharedOpportunitiesWorkspace, { role: 'Student' }],
            [records.DepartmentIssuesWorkspace, {}],
            [people.StudentDirectory, { data: students, onStudent: noop }],
            [people.HodCohortDirectory, { data: students, onStudent: noop }],
            [people.CasesWorkspace, { role: 'HOD' }],
            [people.CasesWorkspace, { role: 'Tutor' }],
            [people.MyCasesWorkspace, {}],
            [people.AssignedWorkWorkspace, { role: 'Faculty' }],
            [department.FacultyDirectory, { onPage: noop }],
            [department.PlacementBoard, { onReviewMatches: noop }],
            [department.DepartmentResourcesWorkspace, { role: 'HOD' }],
            [department.DepartmentResourcesWorkspace, { role: 'Office' }]
        ];
        for (const [Component, props] of pages) {
            const html = render(Component, props);
            expect(html).toContain('kit-workspace');
            expect(html).not.toMatch(/\w \? \w/);
        }
    });

    it('lists every student in the directory with their key measures', async () => {
        const { StudentDirectory } = await import('../src/pages/PeopleWorkspaces');
        const { students } = await import('../src/data/mock');
        const html = render(StudentDirectory, { data: students, onStudent() {} });
        for (const student of students.slice(0, 5)) expect(html).toContain(student.name);
        expect(html).toContain('Mean attendance');
    });
});
