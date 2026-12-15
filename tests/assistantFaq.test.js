import { describe, expect, it } from 'vitest';
import { FAQ, answerFor, linkFor, matchQuestion, startersFor } from '../src/assistant/faq.js';

const expectMatch = (question, id) => expect(matchQuestion(question).entry?.id, question).toBe(id);

describe('rule-based assistant', () => {
  it('has 20 distinct questions, each with an answer for every role', () => {
    expect(FAQ).toHaveLength(20);
    expect(new Set(FAQ.map(entry => entry.id)).size).toBe(20);
    for (const entry of FAQ) for (const role of ['Student', 'HOD', 'Faculty', 'Tutor', 'Office']) expect(answerFor(entry, role).length).toBeGreaterThan(60);
  });

  it('answers every listed question with itself', () => {
    for (const entry of FAQ) expectMatch(entry.question, entry.id);
  });

  it('understands other ways of asking', () => {
    expectMatch('I want to become the secretary of the coding club', 'club-role');
    expectMatch('how can i reserve a lab for tomorrow', 'lab-booking');
    expectMatch('apply on duty for a symposium', 'submit-request');
    expectMatch('where do I write the MoM', 'minutes');
    expectMatch('how many students attended hackathons this year', 'event-attendance');
    expectMatch('export the student list to excel', 'download');
    expectMatch('what does watch mean for a course', 'course-health');
    expectMatch('how is my attendance percentage worked out', 'attendance');
    expectMatch('book the auditorium for our club event', 'event-space');
    expectMatch('upload the excel workbook with marks', 'import');
    expectMatch('is there a keyboard shortcut to search', 'navigate');
    expectMatch('make a custom group with rules', 'custom-group');
  });

  it('says it does not know instead of guessing', () => {
    expect(matchQuestion('what is the weather in Chennai').entry).toBeNull();
    expect(matchQuestion('').entry).toBeNull();
  });

  it('gives role-specific answers and links', () => {
    const entry = FAQ.find(item => item.id === 'club-role');
    expect(answerFor(entry, 'Student')).toMatch(/Submit for HOD approval/);
    expect(answerFor(entry, 'HOD')).toMatch(/Club & Faculty Roles/);
    expect(linkFor(entry, 'Student')).toEqual({ page: 'My Responsibilities', label: 'Open My Responsibilities' });
    expect(startersFor('Student')).toHaveLength(4);
  });
});
