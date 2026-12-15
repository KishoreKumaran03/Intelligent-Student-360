import { demoActors } from './authorizationService';

// Synthetic department calendar used to demonstrate event timing against an
// assigned teaching slot. Replace these records with the institutional timetable.
const events = [
  { id: 'EVT-2026-031', title: 'Applied AI in Practice · Faculty Briefing', date: '2026-10-23', start: '14:00', end: '15:00', venue: 'Seminar Room 1', audience: ['HOD', 'Tutor', 'Faculty'], description: 'Department briefing on the Applied AI in Practice student showcase.', teachingSlots: [{ facultyId: 'faculty:karthik-s', course: 'CS304 · Computer Networks', start: '14:00', end: '15:00' }] },
  { id: 'EVT-2026-032', title: 'Open Source Project Showcase', date: '2026-10-26', start: '17:00', end: '18:30', venue: 'Innovation Hall', audience: ['HOD', 'Tutor', 'Faculty'], description: 'Student teams demonstrate their semester projects and meet new contributors.', teachingSlots: [] },
  { id: 'EVT-2026-033', title: 'CSE Industry Mentoring Forum', date: '2026-10-27', start: '11:00', end: '12:00', venue: 'Online · Teams', audience: ['HOD', 'Tutor', 'Faculty'], description: 'Industry mentors discuss internship preparation and answer student questions.', teachingSlots: [{ facultyId: 'faculty:meera-nair', course: 'CS401 · Software Engineering', start: '11:00', end: '12:00' }] },
];

const facultyForRole = { Tutor: 'faculty:meera-nair', Faculty: 'faculty:karthik-s' };
const minutes = value => { const [hour, minute] = value.split(':').map(Number); return hour * 60 + minute; };

export const eventScheduleService = {
  list(role, actorId = demoActors[role]?.actorId) {
    const facultyId = facultyForRole[role] || (role === 'Faculty' ? actorId : null);
    return events.filter(event => event.audience.includes(role)).map(event => {
      const slot = event.teachingSlots.find(item => item.facultyId === facultyId && minutes(event.start) < minutes(item.end) && minutes(event.end) > minutes(item.start));
      return { ...event, teachingConflict: Boolean(slot), conflictCourse: slot?.course, conflictStart: slot?.start, conflictEnd: slot?.end };
    });
  },
  reminders(role, now = new Date(), actorId = demoActors[role]?.actorId) {
    const nowMs = now.getTime();
    return this.list(role, actorId).filter(event => {
      const startsAt = new Date(`${event.date}T${event.start}:00+05:30`).getTime();
      const endsAt = new Date(`${event.date}T${event.end}:00+05:30`).getTime();
      return startsAt - nowMs <= 24 * 60 * 60 * 1000 && endsAt >= nowMs;
    });
  },
};
