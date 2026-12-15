/**
 * Imports the "Intelligent Student 360 – Data Collection Workbook" (.xlsx) into MongoDB.
 *
 * Sheets: Students, Faculty, Attendance, Assessments, Opportunities & Placements, Alumni,
 * Lab & Resource Information, and the optional Achievements & Participation sheet (one row per student
 * per activity: hackathons, contests, papers, events, certifications, internships, club roles). Row 1 holds the column names from the template; data starts on row 2.
 * Computed values (attendance %, CA average, skills and gaps, readiness, status) are derived here
 * from the detailed rows, as the workbook's Read Me asks, unless the sheet supplies them.
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import readExcelFile from 'read-excel-file/node';
import { studentStatus } from './db.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const SAMPLE_WORKBOOK = join(__dirname, '..', 'sample-data', 'Intelligent_Student_360_Sample_Data.xlsx');

const T = { text: 'text', int: 'int', dec: 'dec', date: 'date', email: 'email' };
export const ACHIEVEMENT_CATEGORIES = ['Hackathon', 'Coding contest', 'Paper presentation', 'Technical event', 'Workshop', 'Certification', 'Internship', 'Club leadership', 'Sports & cultural'];
export const ACHIEVEMENT_LEVELS = ['College', 'Inter-college', 'State', 'National', 'International', 'Industry'];
export const ACHIEVEMENT_RESULTS = ['Winner', 'Runner-up', 'Third place', 'Finalist', 'Top 10', 'Shortlisted', 'Best paper', 'Published', 'Presented', 'Participant', 'Speaker', 'Organiser', 'Completed', 'Certified', 'Office bearer'];
export const SHEETS = {
  students: { sheet: 'Students', key: 'studentId', columns: { studentId: [T.text, true], name: [T.text, true], program: [T.text, true], department: [T.text, true], section: [T.text, true], semester: [T.int, true], tutor: [T.text, true], cgpa: [T.dec, true], attendance: [T.dec, false], ca: [T.text, false], arrears: [T.int, true], achievements: [T.text, false], credits: [T.dec, false], status: [T.text, false], trend: [T.text, false] } },
  faculty: { sheet: 'Faculty', key: 'facultyId', columns: { facultyId: [T.text, true], name: [T.text, true], department: [T.text, true], designation: [T.text, false], email: [T.email, false], courses: [T.text, true], responsibilities: [T.text, false], expertise: [T.text, false], workload: [T.text, false], assignments: [T.text, false] } },
  attendance: { sheet: 'Attendance', columns: { studentId: [T.text, true], courseCode: [T.text, true], courseName: [T.text, false], date: [T.date, true], sessionsHeld: [T.int, true], sessionsPresent: [T.int, true] } },
  assessments: { sheet: 'Assessments', columns: { studentId: [T.text, true], courseCode: [T.text, true], courseName: [T.text, false], assessmentName: [T.text, true], date: [T.date, true], mark: [T.dec, true], maxMark: [T.dec, true], topics: [T.text, false], previousScore: [T.dec, false], followUpScore: [T.dec, false], competency: [T.text, false] } },
  opportunities: { sheet: 'Opportunities & Placements', columns: { opportunityId: [T.text, false], name: [T.text, true], company: [T.text, true], deadline: [T.date, false], skills: [T.text, false], eligibility: [T.text, false], studentId: [T.text, false], applicationStatus: [T.text, false], applicationDate: [T.date, false] } },
  alumni: { sheet: 'Alumni', key: 'alumniId', columns: { alumniId: [T.text, false], name: [T.text, true], graduationYear: [T.int, true], program: [T.text, false], organization: [T.text, false], role: [T.text, false], contactPreference: [T.text, false], lastContact: [T.date, false], interests: [T.text, false], status: [T.text, false], engagementHistory: [T.text, false] } },
  achievements: { sheet: 'Achievements & Participation', optional: true, columns: { studentId: [T.text, true], activity: [T.text, true], category: [T.text, true], level: [T.text, false], organiser: [T.text, false], date: [T.date, true], result: [T.text, true], role: [T.text, false], evidence: [T.text, false] } },
  resources: { sheet: 'Lab & Resource Information', key: 'resourceId', columns: { resourceId: [T.text, true], resourceName: [T.text, true], resourceType: [T.text, true], department: [T.text, false], capacity: [T.int, false], location: [T.text, false], availability: [T.text, false] } }
};

const list = value => String(value ?? '').split(';').map(item => item.trim()).filter(Boolean);
const slug = value => String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const round1 = value => Math.round(value * 10) / 10;
const DEPARTMENT_CODES = { 'computer science': 'CSE', 'computer science and engineering': 'CSE', 'information technology': 'IT', 'electronics and communication': 'ECE' };
const departmentCode = name => DEPARTMENT_CODES[String(name).trim().toLowerCase()] || String(name).split(/\s+/).filter(Boolean).map(word => word[0]).join('').toUpperCase() || 'DEPT';

function cell(value, type) {
  if (value === null || value === undefined || value === '') return { value: null };
  if (type === T.date) {
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? { error: 'is not a valid date' } : { value: value.toISOString().slice(0, 10) };
    const text = String(value).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(Date.parse(text))) return { error: 'must be a date in YYYY-MM-DD format' };
    return { value: text };
  }
  if (type === T.int || type === T.dec) {
    const parsed = typeof value === 'number' ? value : Number(String(value).trim());
    if (!Number.isFinite(parsed)) return { error: 'must be a number' };
    if (type === T.int && !Number.isInteger(parsed)) return { error: 'must be a whole number' };
    return { value: parsed };
  }
  const text = value instanceof Date ? value.toISOString().slice(0, 10) : String(value).trim();
  if (type === T.email && text && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return { error: 'is not a valid email address' };
  return { value: text || null };
}

/** Read and validate a workbook. Returns parsed rows per dataset plus any errors and warnings. */
export async function parseWorkbook(filePath) {
  if (!existsSync(filePath)) throw Object.assign(new Error(`Workbook not found: ${filePath}`), { status: 400 });
  const sheets = await readExcelFile(filePath);
  const byName = new Map(sheets.map(entry => [entry.sheet.trim().toLowerCase(), entry.data]));
  const data = {};
  const errors = [];
  const warnings = [];

  for (const [dataset, spec] of Object.entries(SHEETS)) {
    const rows = byName.get(spec.sheet.toLowerCase());
    data[dataset] = [];
    if (!rows) { warnings.push({ sheet: spec.sheet, message: spec.optional ? 'Optional sheet not included; skipped.' : 'Sheet not found; skipped.' }); continue; }
    const header = (rows[0] || []).map(value => String(value ?? '').trim());
    const missing = Object.entries(spec.columns).filter(([name, [, required]]) => required && !header.includes(name)).map(([name]) => name);
    if (missing.length) { errors.push({ sheet: spec.sheet, row: 1, message: `Missing required column(s): ${missing.join(', ')}` }); continue; }
    rows.slice(1).forEach((row, index) => {
      if (!row || row.every(value => value === null || value === undefined || String(value).trim() === '')) return;
      const record = { _row: index + 2 };
      let ok = true;
      for (const [name, [type, required]] of Object.entries(spec.columns)) {
        const position = header.indexOf(name);
        const parsed = cell(position >= 0 ? row[position] : null, type);
        if (parsed.error) { errors.push({ sheet: spec.sheet, row: index + 2, column: name, message: `${name} ${parsed.error}` }); ok = false; continue; }
        if (required && parsed.value === null) { errors.push({ sheet: spec.sheet, row: index + 2, column: name, message: `${name} is required` }); ok = false; continue; }
        record[name] = parsed.value;
      }
      if (ok) data[dataset].push(record);
    });
  }

  // Cross-sheet and range rules from the template.
  const unique = (dataset, key) => {
    const seen = new Map();
    for (const row of data[dataset]) {
      if (!row[key]) continue;
      const id = String(row[key]).toUpperCase();
      if (seen.has(id)) errors.push({ sheet: SHEETS[dataset].sheet, row: row._row, column: key, message: `${key} ${row[key]} duplicates row ${seen.get(id)}` });
      else seen.set(id, row._row);
    }
  };
  unique('students', 'studentId'); unique('faculty', 'facultyId'); unique('resources', 'resourceId'); unique('alumni', 'alumniId');
  const studentIds = new Set(data.students.map(row => String(row.studentId).toUpperCase()));
  const facultyNames = new Set(data.faculty.map(row => row.name));
  for (const row of data.students) {
    if (row.arrears < 0) errors.push({ sheet: 'Students', row: row._row, column: 'arrears', message: 'arrears must not be negative' });
    if (row.attendance !== null && (row.attendance < 0 || row.attendance > 100)) errors.push({ sheet: 'Students', row: row._row, column: 'attendance', message: 'attendance must be between 0 and 100' });
    if (facultyNames.size && !facultyNames.has(row.tutor)) warnings.push({ sheet: 'Students', row: row._row, column: 'tutor', message: `Tutor "${row.tutor}" does not match a Faculty name exactly` });
  }
  const checkStudent = (dataset, row) => { if (row.studentId && !studentIds.has(String(row.studentId).toUpperCase())) errors.push({ sheet: SHEETS[dataset].sheet, row: row._row, column: 'studentId', message: `studentId ${row.studentId} is not in the Students sheet` }); };
  for (const row of data.attendance) {
    checkStudent('attendance', row);
    if (row.sessionsHeld < 0 || row.sessionsPresent < 0) errors.push({ sheet: 'Attendance', row: row._row, message: 'session counts must not be negative' });
    if (row.sessionsPresent > row.sessionsHeld) errors.push({ sheet: 'Attendance', row: row._row, column: 'sessionsPresent', message: 'sessionsPresent must not exceed sessionsHeld' });
  }
  for (const row of data.assessments) {
    checkStudent('assessments', row);
    if (!(row.maxMark > 0)) errors.push({ sheet: 'Assessments', row: row._row, column: 'maxMark', message: 'maxMark must be greater than zero' });
    else if (row.mark < 0 || row.mark > row.maxMark) errors.push({ sheet: 'Assessments', row: row._row, column: 'mark', message: 'mark must be between zero and maxMark' });
  }
  for (const row of data.opportunities) checkStudent('opportunities', row);
  for (const row of data.achievements || []) {
    checkStudent('achievements', row);
    if (!ACHIEVEMENT_CATEGORIES.includes(row.category)) errors.push({ sheet: SHEETS.achievements.sheet, row: row._row, column: 'category', message: `category must be one of: ${ACHIEVEMENT_CATEGORIES.join(', ')}` });
    if (row.level && !ACHIEVEMENT_LEVELS.includes(row.level)) errors.push({ sheet: SHEETS.achievements.sheet, row: row._row, column: 'level', message: `level must be one of: ${ACHIEVEMENT_LEVELS.join(', ')}` });
    if (!ACHIEVEMENT_RESULTS.includes(row.result)) errors.push({ sheet: SHEETS.achievements.sheet, row: row._row, column: 'result', message: `result must be one of: ${ACHIEVEMENT_RESULTS.join(', ')}` });
  }
  for (const row of data.resources) if (row.capacity !== null && row.capacity <= 0) errors.push({ sheet: 'Lab & Resource Information', row: row._row, column: 'capacity', message: 'capacity must be a positive whole number' });
  for (const row of data.alumni) if (!/^\d{4}$/.test(String(row.graduationYear))) errors.push({ sheet: 'Alumni', row: row._row, column: 'graduationYear', message: 'graduationYear must be a four-digit year' });

  return { data, errors, warnings };
}

/** Map validated workbook rows to the application's record shapes. */
export function toDataset({ data }) {
  const students = data.students.map(row => ({
    id: String(row.studentId).toUpperCase(), name: row.name, program: row.program, department: row.department,
    section: String(row.section).includes('·') ? row.section : `${departmentCode(row.department)} · ${row.section}`, sectionCode: row.section,
    semester: row.semester, mentor: row.tutor, cgpa: row.cgpa,
    attendance: row.attendance ?? 0, attendanceSource: row.attendance === null ? 'register' : 'workbook',
    caSummary: row.ca || '', cia: parseCa(row.ca) ?? 0, ciaSource: parseCa(row.ca) === null ? 'assessments' : 'workbook',
    arrears: row.arrears, achievements: list(row.achievements), credits: row.credits ?? 0,
    enrolmentStatus: row.status || 'Active', trend: row.trend || '', trendSource: row.trend ? 'workbook' : 'assessments', skills: [], gaps: []
  }));
  const faculty = data.faculty.map(row => ({ id: row.facultyId, name: row.name, department: row.department, designation: row.designation || '', email: row.email || '', courses: list(row.courses), responsibilities: list(row.responsibilities), expertise: list(row.expertise), workload: row.workload || '', assignments: list(row.assignments) }));
  const attendance = data.attendance.map(row => ({ id: `${String(row.studentId).toUpperCase()}|${row.courseCode}|${row.date}`, studentId: String(row.studentId).toUpperCase(), courseCode: row.courseCode, courseName: row.courseName || '', date: row.date, sessionsHeld: row.sessionsHeld, sessionsPresent: row.sessionsPresent }));
  const assessments = data.assessments.map(row => ({ id: `${String(row.studentId).toUpperCase()}|${row.courseCode}|${row.assessmentName}`, studentId: String(row.studentId).toUpperCase(), courseCode: row.courseCode, courseName: row.courseName || '', assessmentName: row.assessmentName, date: row.date, mark: row.mark, maxMark: row.maxMark, percent: round1((row.mark / row.maxMark) * 100), topics: list(row.topics), previousScore: row.previousScore, followUpScore: row.followUpScore, competency: row.competency || '' }));

  const opportunities = new Map();
  const applications = [];
  for (const row of data.opportunities) {
    const id = row.opportunityId || `OPP-${slug(`${row.company}-${row.name}`)}`;
    const existing = opportunities.get(id) || { id, name: row.name, company: row.company, deadline: row.deadline || '', skills: [], eligibility: '' };
    existing.skills = [...new Set([...existing.skills, ...list(row.skills)])];
    existing.eligibility = existing.eligibility || row.eligibility || '';
    existing.deadline = existing.deadline || row.deadline || '';
    opportunities.set(id, existing);
    if (row.studentId) applications.push({ id: `${id}|${String(row.studentId).toUpperCase()}`, opportunityId: id, opportunityName: row.name, company: row.company, studentId: String(row.studentId).toUpperCase(), status: row.applicationStatus || 'Applied', applicationDate: row.applicationDate || '' });
  }
  const alumni = data.alumni.map(row => ({ id: row.alumniId || `ALU-${slug(row.name)}-${row.graduationYear}`, name: row.name, graduation: row.graduationYear, program: row.program || '', organization: row.organization || '', role: row.role || '', contactPreference: row.contactPreference || '', lastContact: row.lastContact || '', interests: list(row.interests), status: row.status || '', engagementHistory: list(row.engagementHistory) }));
  const resources = data.resources.map(row => ({ id: row.resourceId, name: row.resourceName, type: row.resourceType, department: row.department || '', capacity: row.capacity ?? null, location: row.location || '', availability: row.availability || '' }));

  // One record per student per activity. Without the optional sheet, the Students.achievements text is used.
  const achievementRows = (data.achievements || []).length
    ? data.achievements.map(row => ({ studentId: String(row.studentId).toUpperCase(), activity: row.activity, category: row.category, level: row.level || '', organiser: row.organiser || '', date: row.date, result: row.result, role: row.role || '', evidence: row.evidence || '', source: 'workbook' }))
    : students.flatMap(student => student.achievements.map(text => ({ studentId: student.id, ...achievementFromText(text), source: 'students sheet' })));
  const achievements = achievementRows.map(row => ({ id: `${row.studentId}|${slug(row.activity)}|${row.date || ''}|${slug(row.result)}`, ...row }));

  return { students, faculty, attendance, assessments, opportunities: [...opportunities.values()], applications, alumni, resources, achievements };
}

/** Best-effort structure for free-text achievements such as "Inter-college hackathon - 3rd place (2026-01-18)". */
export function achievementFromText(text) {
  const match = /^(.*?)\s*\((\d{4}-\d{2}-\d{2})\)\s*$/.exec(String(text));
  const title = (match ? match[1] : String(text)).trim();
  const lower = title.toLowerCase();
  const category = /hackathon|buildathon|innovation challenge/.test(lower) ? 'Hackathon'
    : /paper|journal|conference|symposium/.test(lower) ? 'Paper presentation'
    : /coding|contest|ctf|programming/.test(lower) ? 'Coding contest'
    : /certif/.test(lower) ? 'Certification'
    : /intern/.test(lower) ? 'Internship'
    : /secretary|president|club|executive/.test(lower) && !/competition/.test(lower) ? 'Club leadership'
    : /workshop|bootcamp/.test(lower) ? 'Workshop'
    : 'Technical event';
  const result = /best paper/.test(lower) ? 'Best paper' : /winner|1st place|first place/.test(lower) ? 'Winner' : /2nd place|second place|runner/.test(lower) ? 'Runner-up' : /3rd place|third place/.test(lower) ? 'Third place'
    : /finalist/.test(lower) ? 'Finalist' : /top 10/.test(lower) ? 'Top 10' : /shortlist/.test(lower) ? 'Shortlisted' : /speaker/.test(lower) ? 'Speaker' : /organis|organiz/.test(lower) ? 'Organiser'
    : category === 'Paper presentation' ? 'Presented' : category === 'Certification' ? 'Certified' : category === 'Club leadership' ? 'Office bearer' : 'Participant';
  const level = /international|iccci|journal/.test(lower) ? 'International' : /national|smart india/.test(lower) ? 'National' : /state/.test(lower) ? 'State' : /inter-college|intercollege/.test(lower) ? 'Inter-college' : 'College';
  return { activity: title.replace(/\s+-\s+(national finalist|finalist|winner|2nd place|3rd place|1st place|top 10 team|shortlisted|student speaker|secretary)$/i, '').trim() || title, category, level, organiser: '', date: match ? match[2] : '', result, role: '', evidence: '' };
}

function parseCa(value) {
  if (value === null || value === undefined || value === '') return null;
  const text = String(value);
  const fractions = [...text.matchAll(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/g)].map(match => Number(match[1]) / Number(match[2]));
  if (fractions.length) return round1((fractions.reduce((sum, item) => sum + item, 0) / fractions.length) * 100);
  const plain = Number(text.replace('%', ''));
  return Number.isFinite(plain) ? plain : null;
}

/** Parses simple eligibility text such as "CGPA >= 7.5; no active arrears". Unknown clauses are ignored. */
export function meetsEligibility(student, eligibility) {
  for (const clause of list(eligibility)) {
    const cgpa = /cgpa\s*(>=|≥|>)\s*(\d+(?:\.\d+)?)/i.exec(clause);
    if (cgpa && !(cgpa[1] === '>' ? student.cgpa > Number(cgpa[2]) : student.cgpa >= Number(cgpa[2]))) return false;
    const attendance = /attendance\s*(>=|≥|>)\s*(\d+(?:\.\d+)?)/i.exec(clause);
    if (attendance && !(student.attendance >= Number(attendance[2]))) return false;
    if (/no (active )?arrears?/i.test(clause) && student.arrears > 0) return false;
    const semester = /semester\s*(>=|≥)\s*(\d+)/i.exec(clause);
    if (semester && !(student.semester >= Number(semester[2]))) return false;
  }
  return true;
}

/** Derive attendance %, CA average, skills/gaps, trend, readiness and status from the detailed rows. */
export async function recomputeStudentAggregates(db) {
  const [students, attendance, assessments, opportunities] = await Promise.all(['students', 'attendance', 'assessments', 'opportunities'].map(name => db.collection(name).find({}).toArray()));
  const byStudent = (rows) => rows.reduce((map, row) => map.set(row.studentId, [...(map.get(row.studentId) || []), row]), new Map());
  const attendanceBy = byStudent(attendance);
  const assessmentsBy = byStudent(assessments);
  const updates = [];
  const refreshed = [];
  for (const student of students) {
    const next = {};
    const sessions = attendanceBy.get(student.id) || [];
    const held = sessions.reduce((sum, row) => sum + (row.sessionsHeld || 0), 0);
    if (student.attendanceSource !== 'workbook' && held > 0) next.attendance = round1((sessions.reduce((sum, row) => sum + (row.sessionsPresent || 0), 0) / held) * 100);
    const marks = (assessmentsBy.get(student.id) || []).filter(row => row.maxMark > 0).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const percents = marks.map(row => (row.mark / row.maxMark) * 100);
    if (student.ciaSource !== 'workbook' && percents.length) next.cia = round1(percents.reduce((sum, value) => sum + value, 0) / percents.length);
    const competencies = new Map();
    for (const row of marks) if (row.competency) competencies.set(row.competency, [...(competencies.get(row.competency) || []), (row.mark / row.maxMark) * 100]);
    if (competencies.size) {
      const averaged = [...competencies.entries()].map(([name, values]) => [name, values.reduce((sum, value) => sum + value, 0) / values.length]);
      next.skills = averaged.filter(([, value]) => value >= 60).map(([name]) => name);
      next.gaps = averaged.filter(([, value]) => value < 60).map(([name]) => name);
    }
    if (student.trendSource !== 'workbook' && percents.length >= 2) {
      const half = Math.max(1, Math.floor(percents.length / 2));
      const early = percents.slice(0, half).reduce((sum, value) => sum + value, 0) / half;
      const late = percents.slice(-half).reduce((sum, value) => sum + value, 0) / half;
      const delta = Math.round(late - early);
      next.trend = `${delta >= 0 ? '+' : '−'}${Math.abs(delta)}%`;
    }
    const merged = { ...student, ...next };
    const skills = merged.skills || [];
    const gaps = merged.gaps || [];
    const skillShare = skills.length + gaps.length ? (skills.length / (skills.length + gaps.length)) * 100 : 50;
    next.readiness = Math.max(0, Math.min(100, Math.round(0.35 * Math.min(100, (merged.cgpa || 0) * 10) + 0.25 * (merged.cia || 0) + 0.25 * (merged.attendance || 0) + 0.15 * skillShare - 10 * (merged.arrears || 0))));
    next.status = studentStatus({ attendance: merged.attendance, cia: merged.cia, arrears: merged.arrears });
    updates.push({ updateOne: { filter: { _id: student._id }, update: { $set: next } } });
    refreshed.push({ ...merged, ...next });
  }
  if (updates.length) await db.collection('students').bulkWrite(updates, { ordered: false });
  const oppUpdates = opportunities.map(opp => ({ updateOne: { filter: { _id: opp._id }, update: { $set: { eligible: refreshed.filter(student => meetsEligibility(student, opp.eligibility)).length } } } }));
  if (oppUpdates.length) await db.collection('opportunities').bulkWrite(oppUpdates, { ordered: false });
  return updates.length;
}

/** Validate a workbook and, if it has no errors, replace the imported collections with its contents. */
export async function importWorkbookFile(store, filePath, { dryRun = false } = {}) {
  const parsed = await parseWorkbook(filePath);
  const summary = Object.fromEntries(Object.entries(parsed.data).map(([name, rows]) => [name, rows.length]));
  if (parsed.errors.length || dryRun) return { ok: !parsed.errors.length, imported: false, summary, errors: parsed.errors, warnings: parsed.warnings };
  const dataset = toDataset(parsed);
  const result = await store.loadDataset(dataset);
  const database = await store.db();
  await recomputeStudentAggregates(database);
  await store.touch(['students', 'opportunities'], database);
  return { ok: true, imported: true, summary, loaded: result.loaded, errors: [], warnings: parsed.warnings };
}

export async function loadSampleWorkbook(store) {
  const result = await importWorkbookFile(store, SAMPLE_WORKBOOK);
  if (!result.ok) throw Object.assign(new Error(`The sample workbook has ${result.errors.length} validation error(s).`), { status: 500, details: result.errors.slice(0, 20) });
  return { success: true, count: result.summary.students, ...result };
}
