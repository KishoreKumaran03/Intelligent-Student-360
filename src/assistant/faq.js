/**
 * The demo assistant's knowledge: 20 questions with written answers. No AI model is involved: a
 * question is matched to the closest entry by its words (see matchQuestion below) and that entry's
 * answer is shown. To add or change an answer, edit this list.
 *
 * Each entry:
 *   question  the question as shown in suggestions
 *   also      other ways people ask it (used for matching)
 *   keywords  words that strongly point to this entry (count double)
 *   answer    text, or { Student, HOD, Faculty, Tutor, Office, all } for answers that differ by role
 *   open      the page to offer as a button, by role ({ role: { page, label } }), optional
 */
export const FAQ = [
  {
    id: 'club-role', question: 'How do I request a club role like Secretary?',
    also: ['become club secretary', 'apply for a club position', 'request a responsibility', 'how to get a club post', 'nominate for club role'],
    keywords: ['secretary', 'club', 'role', 'responsibility', 'position', 'post', 'nominate'],
    answer: {
      Student: 'Open My Requests → My Responsibilities. Choose the club and the role (Secretary, Joint Secretary, Executive Member, Technical Lead or Event Lead) and select "Submit for HOD approval". The HOD gets a notification straight away. Once approved, the role shows as Approved, you are notified, and club event-space booking unlocks.',
      HOD: 'Students request club roles from My Requests → My Responsibilities. You get a notification, and the request waits under Approvals → Club & Faculty Roles, where you approve or decline it.',
      all: 'Students request club roles from My Requests → My Responsibilities, and the HOD approves them under Approvals → Club & Faculty Roles. The student is notified of the decision.',
    },
    open: { Student: { page: 'My Responsibilities', label: 'Open My Responsibilities' }, HOD: { page: 'Club & Faculty Roles', label: 'Open Club & Faculty Roles' } },
  },
  {
    id: 'approve-roles', question: 'How does the HOD approve role requests?',
    also: ['approve club secretary', 'where are pending role requests', 'approve responsibility', 'revoke a club role'],
    keywords: ['approve', 'approval', 'pending', 'revoke', 'decline'],
    answer: 'Role requests wait under Approvals → Club & Faculty Roles (the sidebar badge shows how many). Approve or decline each one. The student sees the result immediately and gets a notification. An approved role can be revoked later from the same page, which also removes the extra permissions it gave. Only the HOD can make these decisions; the server refuses anyone else.',
    open: { HOD: { page: 'Club & Faculty Roles', label: 'Open Club & Faculty Roles' } },
  },
  {
    id: 'lab-booking', question: 'How do I book a lab?',
    also: ['reserve a lab', 'lab reservation', 'book a computer lab', 'book a room', 'lab slot'],
    keywords: ['lab', 'labs', 'laboratory', 'reserve', 'reservation', 'slot', 'room'],
    answer: {
      Student: 'Open My Requests → Lab Bookings. Pick the lab, the date and a free slot, add the purpose and submit. The booking shows as Requested until the HOD approves or rejects it; you can cancel it while it is still pending. A slot that is already booked cannot be chosen twice.',
      HOD: 'Student lab bookings arrive under Approvals → Club & Lab Approvals. Review each booking, add a short rationale, then approve or reject it. The student sees the decision immediately.',
      all: 'Students book labs from My Requests → Lab Bookings, and the HOD approves them under Approvals → Club & Lab Approvals.',
    },
    open: { Student: { page: 'Resources', label: 'Open Lab Bookings' }, HOD: { page: 'Club Space Requests', label: 'Open Club & Lab Approvals' } },
  },
  {
    id: 'event-space', question: 'How do I book an event space for my club?',
    also: ['reserve a venue for a club event', 'book auditorium', 'club event booking', 'event hall reservation'],
    keywords: ['venue', 'auditorium', 'hall', 'space', 'club event'],
    answer: {
      Student: 'Only a student with an approved Secretary role can book event spaces for that club. Once your role is approved, open My Requests → My Responsibilities and select "Open club lab bookings", then enter the event, date, time, venue and expected participants. The HOD reviews it under Approvals → Club & Lab Approvals.',
      all: 'Club event spaces are booked by the club\'s approved Secretary and approved by the HOD under Approvals → Club & Lab Approvals.',
    },
    open: { Student: { page: 'My Responsibilities', label: 'Open My Responsibilities' }, HOD: { page: 'Club Space Requests', label: 'Open Club & Lab Approvals' } },
  },
  {
    id: 'submit-request', question: 'How do I submit an OD or academic request?',
    also: ['apply for on duty', 'apply for leave', 'raise a request', 'attendance exemption', 'submit a request', 'od form'],
    keywords: ['od', 'on duty', 'leave', 'request', 'exemption', 'permission', 'apply'],
    answer: {
      Student: 'Open My Requests and select "New request". Choose the type (for example Event participation · OD, Academic or Department), give the reason and attach a supporting document if you have one. It goes straight to the right reviewer: leave, OD and exemptions to your tutor; academic, attendance and project matters to faculty; events, grievances and lab matters to the HOD; documents and records to the office.',
      all: 'Students submit requests from My Requests → New request. Each type is routed automatically: leave, OD and exemptions to the tutor; academic and attendance matters to faculty; events, grievances and lab matters to the HOD; documents to the office.',
    },
    open: { Student: { page: 'Requests & Approvals', label: 'Open My Requests' }, Tutor: { page: 'Requests & Approvals', label: 'Open Requests to Review' }, Faculty: { page: 'Requests & Approvals', label: 'Open Academic Requests' }, HOD: { page: 'Requests & Approvals', label: 'Open Department Approvals' } },
  },
  {
    id: 'request-status', question: 'How do I track the status of my request?',
    also: ['where is my request', 'request still pending', 'who is reviewing my request', 'request needs information'],
    keywords: ['status', 'track', 'pending', 'progress', 'reviewing', 'timeline'],
    answer: {
      Student: 'Open My Requests. Each request shows its status (Under review, Needs information, Approved, Rejected or Completed), who is reviewing it, and a timeline of every step. If the reviewer asks for more information, add it from the same card and it goes back for review. You also get a notification when anything changes.',
      all: 'Every request card shows its status, the current reviewer and a timeline of decisions. Reviewers can approve, reject, ask for more information or escalate to the HOD; the student is notified at each step.',
    },
    open: { Student: { page: 'Requests & Approvals', label: 'Open My Requests' } },
  },
  {
    id: 'minutes', question: 'How are meeting minutes recorded?',
    also: ['record minutes of meeting', 'mom', 'submit minutes', 'formal meeting minutes', 'who writes the minutes'],
    keywords: ['minutes', 'mom', 'recorder', 'formal meeting', 'record'],
    answer: {
      Faculty: 'If you hold the approved Department Meeting Recorder role, open My Meeting Minutes. For each meeting where you are the recorder, enter attendance, discussion points, decisions and action items, then select "Submit for HOD review". The HOD approves the minutes or returns them for correction.',
      Tutor: 'Open My Meeting Minutes. Minutes can only be entered by someone holding the approved Department Meeting Recorder role, for meetings where they are the recorder. Submitted minutes go to the HOD for review.',
      HOD: 'Open Meeting Minutes. Submitted minutes wait for your review (the sidebar badge shows how many); approve them or return them for correction with a reason. Only the approved Department Meeting Recorder can enter minutes.',
      all: 'The approved Department Meeting Recorder enters minutes under Meeting Minutes and submits them to the HOD, who approves them or returns them for correction.',
    },
    open: { Faculty: { page: 'Formal Meetings', label: 'Open My Meeting Minutes' }, Tutor: { page: 'Formal Meetings', label: 'Open My Meeting Minutes' }, HOD: { page: 'Formal Meetings', label: 'Open Meeting Minutes' } },
  },
  {
    id: 'meet-tutor', question: 'How do I request a meeting with my tutor?',
    also: ['meet my mentor', 'book a mentoring session', 'schedule a meeting', 'talk to my tutor'],
    keywords: ['meeting', 'meet', 'tutor', 'mentor', 'mentoring', 'appointment', 'schedule'],
    answer: {
      Student: 'Open Meet My Tutor and select "Request meeting". Give the topic and a preferred time. Your tutor schedules it, and you see the confirmed date on the same page. You can cancel a request while it is still pending.',
      Tutor: 'Meeting requests from your mentees appear under Meetings. Schedule each one, and after the meeting record the outcome, the agreed action and a follow-up date.',
      all: 'Students request meetings from Meet My Tutor; tutors schedule them under Meetings and record the outcome afterwards.',
    },
    open: { Student: { page: 'Meetings', label: 'Open Meet My Tutor' }, Tutor: { page: 'Meetings', label: 'Open Meetings' }, Faculty: { page: 'Meetings', label: 'Open Meetings' }, HOD: { page: 'Meetings', label: 'Open Meetings' } },
  },
  {
    id: 'course-health', question: 'What do "At risk" and "Watch" mean in course health?',
    also: ['course health status', 'why is a course on watch', 'at risk course', 'healthy course meaning'],
    keywords: ['risk', 'watch', 'healthy', 'course health'],
    answer: 'Course health is worked out per course from attendance and continuous assessment (CIA) marks. At risk: the class CA average is below 60%, or 30% or more of students have a CA average below 60%. Watch: 15% or more of students are below 60% in CA, or class attendance is under 78%. Otherwise the course is Healthy. Each card also shows how many students are below 60% in CA and under 75% attendance.',
    open: { HOD: { page: 'Command Centre', label: 'Open Command Centre' } },
  },
  {
    id: 'attendance', question: 'How is attendance calculated?',
    also: ['attendance percentage', 'what is the minimum attendance', 'attendance shortage', 'below 75 attendance'],
    keywords: ['attendance', 'present', 'absent', 'shortage', 'percentage'],
    answer: 'Attendance is sessions attended divided by sessions held, across all of a student\'s courses, taken from the attendance register. Students under 75% are flagged for attention, and the course pages show how many students in each class are under 75%. Students can see their own figures per course under My Learning → Academic Progress.',
    open: { Student: { page: 'Academic Progress', label: 'Open Academic Progress' } },
  },
  {
    id: 'readiness', question: 'How is placement readiness calculated?',
    also: ['placement ready score', 'readiness percentage', 'am i placement ready', 'job readiness'],
    keywords: ['readiness', 'placement', 'ready', 'job', 'employability'],
    answer: 'Placement readiness (0–100%) combines CGPA (35%), CA average (25%), attendance (25%) and the share of competencies at or above 60% (15%), minus 10 points for each active arrear. In Reports & Data, students with an offer are "Placed", 80% or more is "Placement ready", 65–79% "Nearly ready" and below 65% "Needs preparation".',
    open: { HOD: { page: 'Reports', label: 'Open Reports & Data' }, Tutor: { page: 'Reports', label: 'Open Student Reports' }, Faculty: { page: 'Reports', label: 'Open Student Reports' } },
  },
  {
    id: 'classify', question: 'How are students classified in Reports & Data?',
    also: ['student categories', 'group students by achievements', 'classification of students', 'categorise students'],
    keywords: ['classify', 'classification', 'categorise', 'categorize', 'category', 'categories', 'segment'],
    answer: 'Reports & Data puts every student in your scope into groups by five measures: placement readiness, event participation, hackathons and coding contests, paper presentations, and prizes won. Each group states its rule (for example "6 or more events" is Highly active). Select a group to list its students, then download the list.',
    open: { HOD: { page: 'Reports', label: 'Open Reports & Data' }, Tutor: { page: 'Reports', label: 'Open Student Reports' }, Faculty: { page: 'Reports', label: 'Open Student Reports' } },
  },
  {
    id: 'download', question: 'How do I download a report?',
    also: ['export report', 'download as pdf', 'download csv', 'excel report', 'print a report'],
    keywords: ['download', 'export', 'pdf', 'csv', 'excel', 'print'],
    answer: {
      Student: 'Department reports are prepared by staff: the HOD, tutors and faculty download them from Reports & Data. If you need a copy of your own record, ask your tutor.',
      all: 'In Reports & Data, every list has CSV (opens in Excel) and PDF buttons: the whole student table, each classification group, each saved group, the event summary and the full participant list. Downloads include only the students you can see, with the filters you set.',
    },
    open: { HOD: { page: 'Reports', label: 'Open Reports & Data' }, Tutor: { page: 'Reports', label: 'Open Student Reports' }, Faculty: { page: 'Reports', label: 'Open Student Reports' } },
  },
  {
    id: 'custom-group', question: 'How do I create my own student group?',
    also: ['make a custom group', 'save a group of students', 'filter students by rules', 'group students with conditions'],
    keywords: ['custom', 'own group', 'saved group', 'rule', 'rules', 'condition'],
    answer: 'Open Reports & Data → Saved groups and select "New group". Name it, then add rules such as "Hackathons at least 2" and "Placement readiness at least 75". The count updates as you type. Saved groups are shared with the department and update themselves as records change; only the person who made a group, or the HOD, can edit or delete it.',
    open: { HOD: { page: 'Reports', label: 'Open Reports & Data' }, Tutor: { page: 'Reports', label: 'Open Student Reports' }, Faculty: { page: 'Reports', label: 'Open Student Reports' } },
  },
  {
    id: 'event-attendance', question: 'How do I see who attended a hackathon or event?',
    also: ['how many students attended hackathons', 'event participation list', 'who won the hackathon', 'paper presentation list', 'participants of an event'],
    keywords: ['hackathon', 'hackathons', 'participants', 'participation', 'attended', 'paper', 'contest', 'won'],
    answer: 'Open Reports & Data → Events & participation. Choose a category (Hackathon, Coding contest, Paper presentation and so on) and, if you like, a date range. Each event shows how many students took part, prizes won and finalists; expand it to see every participant and their result. The summary and the participant list can be downloaded as CSV or PDF.',
    open: { HOD: { page: 'Reports', label: 'Open Reports & Data' }, Tutor: { page: 'Reports', label: 'Open Student Reports' }, Faculty: { page: 'Reports', label: 'Open Student Reports' } },
  },
  {
    id: 'import', question: 'How do I import student data?',
    also: ['upload the excel workbook', 'import attendance and marks', 'bulk upload students', 'data collection workbook'],
    keywords: ['import', 'upload', 'workbook', 'spreadsheet', 'bulk', 'excel'],
    answer: 'Fill in the Intelligent Student 360 data collection workbook (Students, Faculty, Attendance, Assessments, Opportunities & Placements, Alumni, Lab & Resource Information, and optionally Achievements & Participation). Then open Reports & Data → Data Quality (Maintain Academic Data for tutors and faculty) and import it. Every row is checked first; nothing is imported until the errors are fixed. Attendance %, CA average, skills, readiness and status are calculated for you.',
    open: { HOD: { page: 'Data Import & Quality', label: 'Open Data Quality' }, Tutor: { page: 'Data Import & Quality', label: 'Open Maintain Academic Data' }, Faculty: { page: 'Data Import & Quality', label: 'Open Maintain Academic Data' } },
  },
  {
    id: 'cases', question: 'How does the support case workflow work?',
    also: ['what is a case', 'raise a support case', 'student at risk follow up', 'escalate a case'],
    keywords: ['case', 'cases', 'support', 'intervention', 'escalate', 'follow up'],
    answer: 'A case records support for a student who needs attention (for example low attendance or arrears). A tutor or faculty member creates it with an owner, an action and a due date, updates it as work happens, and can escalate it to the HOD. The HOD sees open cases under Approvals → Department Issues Under Review and closes them once the outcome is recorded.',
    open: { Tutor: { page: 'Cases', label: 'Open Cases & Actions' }, HOD: { page: 'Cases', label: 'Open Department Issues' } },
  },
  {
    id: 'notifications', question: 'How do notifications work?',
    also: ['why did i not get notified', 'where are my alerts', 'desktop notifications', 'live activity'],
    keywords: ['notification', 'notifications', 'notified', 'alert', 'alerts', 'bell', 'activity'],
    answer: 'When someone acts on something that concerns you (a request decided, a role approved, minutes submitted), a card pops up straight away and the bell shows the count. Open the bell for your notifications, or choose Live activity to see who did what across the department. To be told while this tab is in the background, open the bell and select "Turn on" for desktop notifications.',
  },
  {
    id: 'privacy', question: 'Who can see student data?',
    also: ['is my data private', 'what can my tutor see', 'data access', 'who can see my marks'],
    keywords: ['privacy', 'private', 'access', 'see', 'visible', 'scope', 'security'],
    answer: 'Access depends on your role. Students see only their own records. Tutors see their mentees, faculty see the students in their classes, and the HOD sees the department. The server enforces this: a student cannot read or change another student\'s records, and decisions such as approvals can only be made by the right role. Every accepted change is logged in the activity feed.',
  },
  {
    id: 'navigate', question: 'How do I find a page quickly?',
    also: ['search for a page', 'keyboard shortcut', 'dark mode', 'sign out', 'how to use this app'],
    keywords: ['find', 'search', 'shortcut', 'ctrl', 'dark', 'theme', 'sign out', 'logout', 'navigate'],
    answer: 'Press Ctrl+K (Cmd+K on a Mac) to open the command palette: type a page name, a student\'s name or register number, or an action such as "dark mode" or "schedule a meeting", then press Enter. The sidebar groups related pages; the tabs at the top switch between pages in a group. The moon or sun button switches dark mode, and the sign-out button is at the bottom of the sidebar.',
  },
];

/* ------------------------------------------------------------------ matching */

const STOP = new Set('a an the i me my we our you your to of for in on at by with and or is are am be can do does did how what where when who which why will would should could please tell about this that it its there here get give show want need know'.split(' '));
const SYNONYMS = { reserve: 'book', reservation: 'book', booking: 'book', bookings: 'book', booked: 'book', venue: 'space', auditorium: 'space', hall: 'space', mentor: 'tutor', mentoring: 'tutor', mom: 'minutes', export: 'download', excel: 'csv', categorise: 'classify', categorize: 'classify', category: 'classify', categories: 'classify', classification: 'classify', group: 'group', groups: 'group', alerts: 'notification', alert: 'notification', notified: 'notification', notifications: 'notification', logout: 'signout', leave: 'od', duty: 'od', hackathons: 'hackathon', labs: 'lab', laboratory: 'lab', cases: 'case', marks: 'cia', ca: 'cia' };

const stem = word => {
  const w = SYNONYMS[word] || word;
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 3 && w.endsWith('es') && !w.endsWith('ses')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
  return SYNONYMS[w] || w;
};
export const tokens = text => String(text || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\bon duty\b/g, 'od').replace(/\bsign out\b/g, 'signout').split(/\s+/).filter(word => word && !STOP.has(word)).map(stem);

const index = FAQ.map(entry => ({
  entry,
  words: new Set([entry.question, ...entry.also].flatMap(tokens)),
  strong: new Set(entry.keywords.flatMap(tokens)),
  phrases: [entry.question, ...entry.also].map(text => tokens(text).join(' ')),
}));

/**
 * The best entry for a question, with a score from 0 to 1, plus the next-best entries as
 * "did you mean" suggestions. Returns { entry: null } when nothing is close enough.
 */
export function matchQuestion(question, threshold = 0.34) {
  const words = [...new Set(tokens(question))];
  if (!words.length) return { entry: null, score: 0, alternatives: [] };
  const joined = words.join(' ');
  const scored = index.map(item => {
    let hits = 0;
    for (const word of words) hits += item.strong.has(word) ? 2 : item.words.has(word) ? 1 : 0;
    const exact = item.phrases.some(phrase => phrase === joined || (phrase.length > 8 && joined.includes(phrase)));
    const score = exact ? 1 : Math.min(1, hits / (words.length + 1.5));
    return { entry: item.entry, score };
  }).sort((a, b) => b.score - a.score);
  const [best] = scored;
  const alternatives = scored.slice(best.score >= threshold ? 1 : 0, 4).filter(item => item.score >= threshold * 0.6).map(item => item.entry);
  return best.score >= threshold ? { entry: best.entry, score: best.score, alternatives } : { entry: null, score: best.score, alternatives };
}

export function answerFor(entry, role) {
  return typeof entry.answer === 'string' ? entry.answer : entry.answer[role] || entry.answer.all || Object.values(entry.answer)[0];
}

export function linkFor(entry, role) {
  return entry.open?.[role] || null;
}

/** Starter questions that make sense for this role. */
export function startersFor(role) {
  const byRole = {
    Student: ['club-role', 'lab-booking', 'submit-request', 'meet-tutor'],
    HOD: ['approve-roles', 'event-attendance', 'classify', 'minutes'],
    Faculty: ['minutes', 'event-attendance', 'download', 'import'],
    Tutor: ['meet-tutor', 'custom-group', 'cases', 'event-attendance'],
  };
  return (byRole[role] || ['submit-request', 'lab-booking', 'cases', 'import']).map(id => FAQ.find(entry => entry.id === id));
}
