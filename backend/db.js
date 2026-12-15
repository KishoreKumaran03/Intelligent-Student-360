/**
 * Intelligent Student 360 data store, backed by MongoDB.
 *
 * Two kinds of data live here:
 *  - Records (students, faculty, cases, ...) in one collection each, keyed by `id`.
 *  - Shared workspace state (`app_state`): the JSON documents the browser services keep
 *    under student360.demo.* (requests, reservations, notifications, meetings, ...).
 *    Every write bumps a global change counter so other browsers can poll for changes.
 */
import { ENTITY_COLLECTIONS, SNAPSHOT_COLLECTIONS, connect, currentSeq, getDb, isConnected, nextSeq } from './mongo.js';


const NEWEST_FIRST = new Set(['cases', 'meetings', 'requests', 'opportunities', 'imports', 'reservations', 'applications']);
const STATE_KEY = /^[A-Za-z0-9][A-Za-z0-9._:\-]{0,159}$/;
const MAX_STATE_BYTES = 8 * 1024 * 1024;

export class DatabaseUnavailableError extends Error {
  constructor(message = 'The database is not reachable. Start MongoDB and try again.') {
    super(message);
    this.code = 'DB_UNAVAILABLE';
    this.status = 503;
  }
}

const now = () => new Date().toISOString();
const clean = ({ _id, _order, ...rest }) => rest;
const toList = value => (Array.isArray(value) ? value : typeof value === 'string' && value.trim() ? value.split(/[;,]/).map(item => item.trim()).filter(Boolean) : []);
const num = (value, fallback = 0) => { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : fallback; };
const initialsOf = name => String(name || '').replace(/^(Dr\.|Prof\.|Mr\.|Ms\.|Mrs\.)\s*/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();

/* ------------------------------------------------------------------ normalisers */

export function studentStatus({ attendance, cia, arrears }) {
  if (arrears >= 2 || (attendance && attendance < 65)) return 'High priority';
  if (arrears > 0 || (attendance && attendance < 75) || (cia && cia < 60)) return 'Needs attention';
  return 'On track';
}

const normalisers = {
  students(input) {
    const id = String(input.id || input.studentId || '').trim().toUpperCase();
    const name = String(input.name || input.studentName || '').trim();
    if (!id || !name) throw Object.assign(new Error('A student needs an ID and a name.'), { status: 400 });
    const attendance = num(input.attendance);
    const cia = num(input.cia);
    const arrears = Math.max(0, Math.round(num(input.arrears)));
    return {
      ...input,
      id, name,
      initials: input.initials || initialsOf(name),
      program: input.program || 'B.Tech Computer Science',
      department: input.department || 'Computer Science',
      section: input.section || 'CSE · A',
      semester: Math.max(1, Math.round(num(input.semester, 1))),
      mentor: input.mentor || input.tutor || 'Unassigned',
      cgpa: num(input.cgpa), attendance, cia, arrears,
      credits: num(input.credits),
      readiness: num(input.readiness, 50),
      status: input.status || studentStatus({ attendance, cia, arrears }),
      trend: input.trend || '0%',
      skills: toList(input.skills),
      gaps: toList(input.gaps),
      achievements: toList(input.achievements)
    };
  },
  faculty(input) {
    const name = String(input.name || input.facultyName || '').trim();
    const id = String(input.id || input.facultyId || (name ? `faculty:${name.toLowerCase().replace(/^(dr|prof)\.?\s*/, '').replace(/[^a-z0-9]+/g, '-')}` : '')).trim();
    if (!id || !name) throw Object.assign(new Error('A faculty member needs an ID and a name.'), { status: 400 });
    return { ...input, id, name, department: input.department || 'Computer Science', courses: toList(input.courses), responsibilities: toList(input.responsibilities), expertise: toList(input.expertise), assignments: toList(input.assignments) };
  },
  cases(input) {
    return { ...input, id: input.id || `CASE-${Date.now().toString().slice(-6)}`, studentId: input.studentId || '', student: input.student || input.studentName || 'Student', type: input.type || 'Academic support', priority: input.priority || 'Medium', owner: input.owner || 'Unassigned', status: input.status || 'Open', due: input.due || 'Upcoming', evidence: input.evidence || input.reason || 'Case recorded.' };
  },
  meetings(input) {
    return { ...input, id: input.id || `MTG-${Date.now().toString().slice(-6)}`, title: input.title || 'Mentoring check-in', studentId: input.studentId || '', studentName: input.studentName || '', date: input.date || now().slice(0, 10), meta: input.meta || input.purpose || 'Academic review', owner: input.owner || 'Assigned Tutor', status: input.status || 'Scheduled' };
  },
  requests(input) {
    return { ...input, id: input.id || `REQ-${Date.now().toString().slice(-6)}`, who: input.who || input.studentName || 'Student', studentId: input.studentId || '', type: input.type || 'Academic request', date: input.date || now().slice(0, 10), status: input.status || 'Pending', reason: input.reason || '', nextAction: input.nextAction || 'Awaiting review', timeline: Array.isArray(input.timeline) ? input.timeline : [{ action: 'Submitted', at: now() }] };
  },
  opportunities(input) {
    if (!input.name) throw Object.assign(new Error('An opportunity needs a name.'), { status: 400 });
    return { ...input, id: input.id || `OPP-${Date.now().toString().slice(-6)}`, company: input.company || 'Organisation', deadline: input.deadline || 'Ongoing', skills: toList(input.skills), eligible: num(input.eligible) };
  }
};

/* ------------------------------------------------------------------ three-way merge for shared state */

const isRecordList = value => Array.isArray(value) && value.every(item => item && typeof item === 'object' && !Array.isArray(item) && item.id != null);

/**
 * Apply the edits a client made (base -> mine) on top of the current server value (theirs).
 * Lists of records with `id` merge per record, so two people adding or updating different
 * records never overwrite each other. Anything else is last-write-wins.
 */
export function mergeState(base, mine, theirs) {
  if (!isRecordList(mine) || !isRecordList(theirs) || (base != null && !isRecordList(base))) return mine;
  const baseMap = new Map((base || []).map(item => [String(item.id), JSON.stringify(item)]));
  const mineIds = new Set(mine.map(item => String(item.id)));
  const deleted = new Set([...baseMap.keys()].filter(id => !mineIds.has(id)));
  const changed = new Map();
  mine.forEach((item, index) => { const key = String(item.id); if (baseMap.get(key) !== JSON.stringify(item)) changed.set(key, { item, index }); });
  const result = theirs.filter(item => !deleted.has(String(item.id))).map(item => (changed.has(String(item.id)) ? changed.get(String(item.id)).item : item));
  const present = new Set(result.map(item => String(item.id)));
  const added = [...changed.entries()].filter(([id]) => !present.has(id));
  const front = added.filter(([, { index }]) => index < mine.length / 2).map(([, { item }]) => item);
  const back = added.filter(([, { index }]) => index >= mine.length / 2).map(([, { item }]) => item);
  return [...front, ...result, ...back];
}

/* ------------------------------------------------------------------ store */

class Database {
  constructor() {
    this.aiConfig = {
      provider: process.env.AI_PROVIDER || 'gemini',
      model: process.env.AI_MODEL || '',
      apiKey: process.env.AI_API_KEY || '',
      baseUrl: process.env.AI_BASE_URL || ''
    };
    this.lastError = null;
    this.changeListeners = new Set();
  }

  /** Tell listeners (the live event stream) that something was stored. Never throws. */
  changed(event) {
    for (const listener of this.changeListeners) { try { listener(event); } catch { /* a listener failing must not fail the write */ } }
  }

  onChange(listener) { this.changeListeners.add(listener); return () => this.changeListeners.delete(listener); }

  /** Kept for the AI module, which reads `db.state.aiConfig` synchronously. */
  get state() { return { aiConfig: this.aiConfig }; }

  get connected() { return isConnected(); }

  async init() {
    try {
      const db = await connect();
      const saved = await db.collection('settings').findOne({ _id: 'aiConfig' });
      if (saved) this.aiConfig = { ...this.aiConfig, ...clean(saved) };
      this.lastError = null;
      return true;
    } catch (error) {
      this.lastError = error.message;
      return false;
    }
  }

  async db() {
    try {
      return await getDb();
    } catch (error) {
      this.lastError = error.message;
      throw new DatabaseUnavailableError();
    }
  }

  /* ---------------- change tracking ---------------- */

  async touch(names, db) {
    const seq = await nextSeq(db);
    await Promise.all([].concat(names).map(name => db.collection('collection_meta').updateOne({ _id: name }, { $set: { seq, updatedAt: now() } }, { upsert: true })));
    this.changed({ seq, collections: [].concat(names) });
    return seq;
  }

  async changesSince(since) {
    const db = await this.db();
    const after = Math.max(0, Number(since) || 0);
    const [seq, state, collections] = await Promise.all([
      currentSeq(db),
      db.collection('app_state').find({ seq: { $gt: after } }).toArray(),
      db.collection('collection_meta').find({ seq: { $gt: after } }).toArray()
    ]);
    return {
      seq,
      state: state.map(doc => ({ key: doc._id, value: doc.value, version: doc.version, updatedBy: doc.updatedBy, updatedAt: doc.updatedAt })),
      collections: collections.map(doc => doc._id)
    };
  }

  /* ---------------- records ---------------- */

  async list(name, filter = {}) {
    const db = await this.db();
    const rows = await db.collection(name).find(filter).sort({ _order: NEWEST_FIRST.has(name) ? -1 : 1 }).toArray();
    return rows.map(clean);
  }

  /**
   * Everything the browser needs in one call. A student account receives only its own student
   * record, course detail and applications; staff receive the department's records.
   */
  async getAll(user) {
    const entries = await Promise.all(SNAPSHOT_COLLECTIONS.map(async name => [name, await this.list(name)]));
    const data = { ...Object.fromEntries(entries), ...await this.academicSummaries() };
    if (user?.role === 'Student') {
      const own = String(user.institutionId || '').toUpperCase();
      data.students = data.students.filter(row => row.id === own);
      data.academics = data.academics.filter(row => row.studentId === own);
      data.applications = data.applications.filter(row => row.studentId === own);
      data.achievements = (data.achievements || []).filter(row => row.studentId === own);
    }
    return data;
  }

  /**
   * Course-level views of the Attendance and Assessments sheets:
   *  - academics: one row per student and course (attendance, each assessment, CA average);
   *  - courses: one row per course (class attendance, CA average, students below the thresholds).
   */
  async academicSummaries() {
    const db = await this.db();
    const [attendance, assessments, students, faculty] = await Promise.all(['attendance', 'assessments', 'students', 'faculty'].map(name => db.collection(name).find({}).toArray()));
    const round1 = value => Math.round(value * 10) / 10;
    const rows = new Map();
    const rowFor = (studentId, courseCode, courseName) => {
      const key = `${studentId}|${courseCode}`;
      if (!rows.has(key)) rows.set(key, { id: key, studentId, courseCode, courseName: courseName || '', sessionsHeld: 0, sessionsPresent: 0, weeks: [], assessments: [] });
      const row = rows.get(key);
      if (!row.courseName && courseName) row.courseName = courseName;
      return row;
    };
    for (const item of attendance) {
      const row = rowFor(item.studentId, item.courseCode, item.courseName);
      row.sessionsHeld += item.sessionsHeld || 0;
      row.sessionsPresent += item.sessionsPresent || 0;
      row.weeks.push([item.date, item.sessionsHeld || 0, item.sessionsPresent || 0]);
    }
    for (const item of assessments) {
      if (!(item.maxMark > 0)) continue;
      rowFor(item.studentId, item.courseCode, item.courseName).assessments.push({ name: item.assessmentName, date: item.date, mark: item.mark, maxMark: item.maxMark, percent: round1((item.mark / item.maxMark) * 100), competency: item.competency || '', topics: item.topics || [], previousScore: item.previousScore ?? null, followUpScore: item.followUpScore ?? null });
    }
    const academics = [...rows.values()].map(({ weeks, ...row }) => {
      weeks.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
      const share = list => { const held = list.reduce((sum, week) => sum + week[1], 0); return held ? round1((list.reduce((sum, week) => sum + week[2], 0) / held) * 100) : null; };
      row.assessments.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      return {
        ...row,
        attendance: row.sessionsHeld ? round1((row.sessionsPresent / row.sessionsHeld) * 100) : null,
        earlyAttendance: share(weeks.slice(0, 4)),
        recentAttendance: share(weeks.slice(-4)),
        average: row.assessments.length ? round1(row.assessments.reduce((sum, item) => sum + item.percent, 0) / row.assessments.length) : null
      };
    }).sort((a, b) => a.id.localeCompare(b.id));

    const studentById = new Map(students.map(student => [student.id, student]));
    const byCourse = new Map();
    for (const row of academics) byCourse.set(row.courseCode, [...(byCourse.get(row.courseCode) || []), row]);
    const courses = [...byCourse.entries()].map(([courseCode, list]) => {
      const held = list.reduce((sum, row) => sum + row.sessionsHeld, 0);
      const scored = list.filter(row => row.average !== null);
      const average = scored.length ? round1(scored.reduce((sum, row) => sum + row.average, 0) / scored.length) : null;
      const attendancePct = held ? round1((list.reduce((sum, row) => sum + row.sessionsPresent, 0) / held) * 100) : null;
      const belowAverage = scored.filter(row => row.average < 60).length;
      const belowAttendance = list.filter(row => row.attendance !== null && row.attendance < 75).length;
      const names = [...new Set(list.flatMap(row => row.assessments.map(item => item.name)))];
      const enrolled = list.map(row => studentById.get(row.studentId)).filter(Boolean);
      const atRisk = (average !== null && average < 60) || belowAverage / (list.length || 1) >= 0.3;
      const watch = belowAverage / (list.length || 1) >= 0.15 || (attendancePct !== null && attendancePct < 78);
      return {
        id: courseCode, courseCode, courseName: list.find(row => row.courseName)?.courseName || '',
        students: list.length, attendance: attendancePct, average, belowAverage, belowAttendance,
        semester: enrolled[0]?.semester ?? null,
        sections: [...new Set(enrolled.map(student => student.section))].sort(),
        faculty: faculty.filter(person => (person.courses || []).some(course => String(course).toUpperCase().startsWith(courseCode.toUpperCase()))).map(person => person.name),
        assessments: names.map(name => { const marks = list.flatMap(row => row.assessments.filter(item => item.name === name)); return { name, date: marks[0]?.date || '', average: marks.length ? round1(marks.reduce((sum, item) => sum + item.percent, 0) / marks.length) : null }; }),
        health: atRisk ? 'At risk' : watch ? 'Watch' : 'Healthy'
      };
    }).sort((a, b) => a.courseCode.localeCompare(b.courseCode));
    return { academics, courses };
  }

  async counts() {
    const db = await this.db();
    const entries = await Promise.all(ENTITY_COLLECTIONS.map(async name => [name, await db.collection(name).estimatedDocumentCount()]));
    return Object.fromEntries(entries);
  }

  async upsert(name, input, userId) {
    if (!ENTITY_COLLECTIONS.includes(name)) throw Object.assign(new Error('Unknown collection.'), { status: 400 });
    const db = await this.db();
    const record = (normalisers[name] || (value => ({ ...value })))(input || {});
    if (!record.id) throw Object.assign(new Error('Record id is required.'), { status: 400 });
    const stamp = now();
    const { createdAt, ...fields } = clean(record);
    await db.collection(name).updateOne(
      { id: record.id },
      { $set: { ...fields, updatedAt: stamp, updatedBy: userId || null }, $setOnInsert: { createdAt: createdAt || stamp, _order: Date.now() } },
      { upsert: true }
    );
    await this.touch(name, db);
    return clean(await db.collection(name).findOne({ id: record.id }));
  }

  async remove(name, id) {
    const db = await this.db();
    const result = await db.collection(name).deleteOne({ id: { $regex: `^${String(id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } });
    if (result.deletedCount) await this.touch(name, db);
    return result.deletedCount > 0;
  }

  async replaceCollection(name, rows, existingDb) {
    const db = existingDb || await this.db();
    const normalise = normalisers[name] || (value => ({ ...value }));
    const stamp = now();
    const base = Date.now();
    const docs = [];
    const seen = new Set();
    rows.forEach((row, index) => {
      const record = clean(normalise(row));
      if (!record.id || seen.has(String(record.id))) return;
      seen.add(String(record.id));
      docs.push({ ...record, createdAt: record.createdAt || stamp, updatedAt: stamp, _order: NEWEST_FIRST.has(name) ? base + rows.length - index : base + index });
    });
    await db.collection(name).deleteMany({});
    if (docs.length) await db.collection(name).insertMany(docs, { ordered: false });
    await this.touch(name, db);
    return docs.length;
  }

  /** Replace the core record collections with a dataset (the demo cohort, or an import). */
  async loadDataset(dataset = {}) {
    const db = await this.db();
    const loaded = {};
    for (const name of ENTITY_COLLECTIONS) {
      if (Array.isArray(dataset[name])) loaded[name] = await this.replaceCollection(name, dataset[name], db);
    }
    return { success: true, loaded, count: loaded.students || 0 };
  }

  async clearAll({ includeState = true } = {}) {
    const db = await this.db();
    await Promise.all(ENTITY_COLLECTIONS.map(name => db.collection(name).deleteMany({})));
    await this.touch(ENTITY_COLLECTIONS, db);
    if (includeState) { await this.clearState(db); await db.collection('activity').deleteMany({}); }
    return { success: true, message: 'All institutional data cleared.' };
  }

  async seedInitialSampleData() {
    const { loadSampleWorkbook } = await import('./importWorkbook.js');
    return loadSampleWorkbook(this);
  }

  /** Spreadsheet/CSV rows posted by the in-app import flow. */
  async importBatch(dataset, rows, userId) {
    let importedCount = 0;
    if (dataset === 'students' || dataset === 'faculty') {
      for (const row of rows) {
        try { await this.upsert(dataset, row, userId); importedCount += 1; } catch { /* row skipped */ }
      }
    } else if (dataset === 'attendance' || dataset === 'assessments') {
      const db = await this.db();
      for (const row of rows) {
        const studentId = String(row.studentId || row.register_no || row.id || '').trim().toUpperCase();
        const student = studentId && await db.collection('students').findOne({ id: studentId });
        if (!student) continue;
        if (dataset === 'attendance') {
          const held = num(row.sessionsHeld ?? row.sessions_held);
          const present = num(row.sessionsPresent ?? row.sessions_present);
          if (held > 0) {
            await db.collection('attendance').updateOne({ id: `${studentId}|${row.courseCode || row.course_code}|${row.date || row.attendance_date}` }, { $set: { studentId, courseCode: row.courseCode || row.course_code, date: row.date || row.attendance_date, sessionsHeld: held, sessionsPresent: Math.min(held, present) } }, { upsert: true });
          }
        } else {
          await db.collection('assessments').updateOne({ id: `${studentId}|${row.courseCode || row.course_code}|${row.assessmentName || row.assessment || 'CIA'}` }, { $set: { studentId, courseCode: row.courseCode || row.course_code, assessmentName: row.assessmentName || row.assessment || 'CIA', mark: num(row.mark), maxMark: num(row.maxMark, 100), date: row.date } }, { upsert: true });
        }
        importedCount += 1;
      }
      const { recomputeStudentAggregates } = await import('./importWorkbook.js');
      await recomputeStudentAggregates(db);
      await this.touch(['students', dataset], db);
    }
    const entry = { id: `IMP-${Date.now()}`, dataset, rowCount: rows.length, importedCount, importedAt: now(), importedBy: userId || null };
    await this.upsert('imports', entry, userId);
    return entry;
  }

  /* ---------------- shared workspace state ---------------- */

  async getStateSnapshot() {
    const db = await this.db();
    const [seq, docs] = await Promise.all([currentSeq(db), db.collection('app_state').find({}).toArray()]);
    return { seq, entries: docs.map(doc => ({ key: doc._id, value: doc.value, version: doc.version })) };
  }

  /**
   * Store one shared state document. `baseVersion` and `base` are what the client last saw from the
   * server; when someone else changed it in between, the client's edits are merged on top.
   */
  async getState(key) {
    const db = await this.db();
    return (await db.collection('app_state').findOne({ _id: key }))?.value;
  }

  /**
   * `guard(before, after)` (optional) checks the write against the server's rules and may adjust the
   * value; it returns { value, activity } or throws. It runs on the merged value, inside the retry
   * loop, so a rule is always checked against what is really stored.
   */
  async putState(key, { value, base, baseVersion } = {}, userId, guard) {
    if (!STATE_KEY.test(String(key))) throw Object.assign(new Error('Invalid state key.'), { status: 400 });
    if (value === undefined) throw Object.assign(new Error('A value is required.'), { status: 400 });
    if (Buffer.byteLength(JSON.stringify(value)) > MAX_STATE_BYTES) throw Object.assign(new Error('This record is too large to store.'), { status: 413 });
    const db = await this.db();
    const states = db.collection('app_state');
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const current = await states.findOne({ _id: key });
      if (!current) {
        const checked = guard ? await guard(undefined, value) : { value, activity: [] };
        const seq = await nextSeq(db);
        try {
          await states.insertOne({ _id: key, value: checked.value, version: 1, seq, updatedAt: now(), updatedBy: userId || null });
          return { key, value: checked.value, version: 1, merged: false, seq, activity: checked.activity };
        } catch (error) {
          if (error?.code === 11000) continue;
          throw error;
        }
      }
      const merged = Number(baseVersion) === current.version ? value : mergeState(base, value, current.value);
      if (JSON.stringify(merged) === JSON.stringify(current.value)) return { key, value: current.value, version: current.version, merged: merged !== value, activity: [] };
      const checked = guard ? await guard(current.value, merged) : { value: merged, activity: [] };
      const next = checked.value;
      const seq = await nextSeq(db);
      const result = await states.updateOne({ _id: key, version: current.version }, { $set: { value: next, version: current.version + 1, seq, updatedAt: now(), updatedBy: userId || null } });
      if (result.matchedCount) return { key, value: next, version: current.version + 1, merged: next !== value, seq, activity: checked.activity };
    }
    throw Object.assign(new Error('This record is being changed by several people at once. Try again.'), { status: 409 });
  }

  /* ---------------- activity feed ---------------- */

  async addActivity(entries) {
    if (!entries.length) return [];
    const db = await this.db();
    await db.collection('activity').insertMany(entries.map(entry => ({ ...entry, _id: entry.id })));
    return entries;
  }

  async listActivity(limit = 60) {
    const db = await this.db();
    return (await db.collection('activity').find({}).sort({ at: -1 }).limit(Math.min(200, Math.max(1, limit))).toArray()).map(({ _id, ...entry }) => entry);
  }

  async clearState(existingDb) {
    const db = existingDb || await this.db();
    const keys = await db.collection('app_state').distinct('_id');
    if (!keys.length) return 0;
    const seq = await nextSeq(db);
    // Keep tombstones so open browsers learn the value was cleared.
    await db.collection('app_state').updateMany({}, { $set: { value: null, seq, updatedAt: now() }, $inc: { version: 1 } });
    this.changed({ seq, keys });
    return keys.length;
  }

  /* ---------------- AI configuration ---------------- */

  getAiConfig() {
    return {
      provider: this.aiConfig.provider || 'gemini',
      model: this.aiConfig.model || '',
      hasKey: Boolean(this.aiConfig.apiKey || process.env.AI_API_KEY),
      baseUrl: this.aiConfig.baseUrl || ''
    };
  }

  async updateAiConfig(config = {}) {
    this.aiConfig = {
      provider: config.provider || this.aiConfig.provider || 'gemini',
      model: config.model !== undefined ? config.model : this.aiConfig.model,
      apiKey: config.apiKey !== undefined ? config.apiKey : this.aiConfig.apiKey,
      baseUrl: config.baseUrl !== undefined ? config.baseUrl : this.aiConfig.baseUrl
    };
    const db = await this.db();
    await db.collection('settings').updateOne({ _id: 'aiConfig' }, { $set: this.aiConfig }, { upsert: true });
    return this.getAiConfig();
  }
}

export const db = new Database();
