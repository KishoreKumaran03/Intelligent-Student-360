import { describe, expect, it } from 'vitest';
import { achievementFromText, parseWorkbook, SAMPLE_WORKBOOK, toDataset } from '../backend/importWorkbook.js';
import { checkStateWrite } from '../backend/rules.js';
import { CLASSIFICATIONS, buildProfiles, classify, describeRules, eventSummary, matchesRules, metricsFor } from '../src/services/studentInsightService.js';

const nila = { id: '22CS009', name: 'Nila Krishnan', section: 'CSE · A', semester: 7, readiness: 82, cgpa: 8.4, attendance: 91 };
const ravi = { id: '22CS010', name: 'Ravi Kumar', section: 'CSE · B', semester: 7, readiness: 58, cgpa: 6.9, attendance: 74 };
const entries = [
  { studentId: '22CS009', activity: 'Smart India Hackathon 2026', category: 'Hackathon', level: 'National', date: '2026-08-26', result: 'Finalist' },
  { studentId: '22CS009', activity: 'Inter-college coding contest', category: 'Coding contest', level: 'Inter-college', date: '2026-01-18', result: 'Winner' },
  { studentId: '22CS009', activity: 'ICCCI 2026', category: 'Paper presentation', level: 'International', date: '2026-03-14', result: 'Published' },
  { studentId: '22CS009', activity: 'Google Cloud Associate', category: 'Certification', level: 'International', date: '2026-04-02', result: 'Certified' },
  { studentId: '22CS010', activity: 'Smart India Hackathon 2026', category: 'Hackathon', level: 'National', date: '2026-08-26', result: 'Participant' },
];

describe('student classification', () => {
  it('counts each kind of activity from the records', () => {
    const m = metricsFor(nila, entries, [{ studentId: '22CS009', status: 'Offer received' }], [{ personId: '22CS009', status: 'Approved' }]);
    expect(m).toMatchObject({ events: 3, hackathons: 1, contests: 1, papers: 1, published: 1, wins: 1, podiums: 2, certifications: 1, offers: 1, leadership: 1, highLevel: 2 });
  });

  it('puts each student in exactly one group per classification, with the stated rule', () => {
    const [a, b] = buildProfiles([nila, ravi], entries, [], []);
    expect(a.groups.placement.label).toBe('Placement ready');
    expect(b.groups.placement.label).toBe('Needs preparation');
    expect(a.groups.competitions.label).toBe('Prize winners');
    expect(b.groups.competitions.label).toBe('Participants');
    expect(a.groups.papers.label).toBe('Published or awarded');
    expect(b.groups.participation.label).toBe('Occasional');
    for (const item of CLASSIFICATIONS) expect(item.groups.at(-1).test({})).toBe(true); // nobody falls through
    expect(classify(metricsFor(ravi, [], [], []), CLASSIFICATIONS.find(c => c.id === 'achievements')).label).toBe('No recorded activity');
  });

  it('applies saved group rules and describes them in words', () => {
    const rules = [{ metric: 'hackathons', op: 'gte', value: 1 }, { metric: 'readiness', op: 'gte', value: 75 }];
    expect(matchesRules(metricsFor(nila, entries), rules)).toBe(true);
    expect(matchesRules(metricsFor(ravi, entries), rules)).toBe(false);
    expect(describeRules(rules)).toBe('Hackathons at least 1 and Placement readiness (%) at least 75');
  });

  it('summarises who took part in each event', () => {
    const summary = eventSummary(entries, new Map([[nila.id, nila], [ravi.id, ravi]]));
    const sih = summary.find(e => e.activity === 'Smart India Hackathon 2026');
    expect(sih).toMatchObject({ count: 2, winners: 0, finalists: 1, category: 'Hackathon' });
  });
});

describe('achievements in the workbook', () => {
  it('loads the Achievements & Participation sheet from the sample workbook', async () => {
    const parsed = await parseWorkbook(SAMPLE_WORKBOOK);
    expect(parsed.errors).toEqual([]);
    const { achievements, students } = toDataset(parsed);
    expect(achievements.length).toBeGreaterThan(300);
    expect(new Set(achievements.map(row => row.id)).size).toBe(achievements.length);
    const ids = new Set(students.map(s => s.id));
    expect(achievements.every(row => ids.has(row.studentId))).toBe(true);
    expect(achievements.some(row => row.studentId === '22CS018' && row.activity === 'Smart India Hackathon 2026' && row.result === 'Finalist')).toBe(true);
  });

  it('reads free-text achievements when the optional sheet is missing', () => {
    expect(achievementFromText('Inter-college hackathon - 3rd place (2026-01-18)')).toMatchObject({ category: 'Hackathon', result: 'Third place', date: '2026-01-18', level: 'Inter-college' });
    expect(achievementFromText('Best paper award, National Conference on Data Science')).toMatchObject({ category: 'Paper presentation', result: 'Best paper', level: 'National' });
  });
});

describe('saved groups on the server', () => {
  const faculty = { id: 'u2', role: 'Faculty', name: 'Prof. Karthik S' };
  const tutor = { id: 'u4', role: 'Tutor', name: 'Dr. Meera Nair' };
  const student = { id: 'u3', role: 'Student', name: 'Nila Krishnan', institutionId: '22CS009' };
  const group = { id: 'GRP-1', name: 'Hackathon finalists', ownerId: 'u2', rules: [] };
  const write = (user, before, after) => checkStateWrite({ key: 'reports.student-groups', user, before, after, lookup: async () => [] });

  it('lets staff save their own groups and keeps others from changing them', async () => {
    await write(faculty, [], [group]);
    await expect(write(tutor, [group], [{ ...group, name: 'Renamed' }])).rejects.toThrow(/created this group/);
    await expect(write(tutor, [group], [])).rejects.toThrow(/created this group/);
    await expect(write(student, [], [{ ...group, ownerId: 'u3' }])).rejects.toThrow(/staff/);
  });
});
