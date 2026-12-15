/**
 * Intelligent Student 360 - Institutional Data Store
 * Provides persistent state management synchronized with localStorage and backend REST APIs.
 */

import { api } from './apiClient';

const STORAGE_KEY = 'student360_institutional_data';
const COLLECTIONS = ['students', 'faculty', 'cases', 'meetings', 'requests', 'opportunities', 'resources', 'alumni', 'applications', 'academics', 'courses', 'achievements'];

/** Send a write to the server; failures are logged and the local copy is kept. */
function remote(path, method, body) {
  return api(path, { method, body }).catch(error => { if (!error.offline) console.warn(`${method} ${path}:`, error.message); });
}
const IS_TEST = typeof describe !== 'undefined' || typeof it !== 'undefined' || (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test');

class InstitutionalDataStore {
  constructor() {
    this.listeners = new Set();
    this.state = {
      students: [],
      faculty: [],
      cases: [],
      meetings: [],
      requests: [],
      opportunities: [],
      resources: [],
      alumni: [],
      applications: [],
      academics: [],
      courses: [],
      initialized: false
    };

    if (!IS_TEST && typeof window !== 'undefined') {
      this.loadFromStorage();
    }
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    for (const listener of this.listeners) {
      try {
        listener(this.state);
      } catch (err) {
        console.error('DataStore listener error:', err);
      }
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('student360:data-change'));
    }
  }

  loadFromStorage() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (parsed) for (const name of COLLECTIONS) this.state[name] = Array.isArray(parsed[name]) ? parsed[name] : [];
    } catch { /* corrupt or unavailable storage: start empty */ }
    this.state.initialized = true;
  }

  saveToStorage() {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(COLLECTIONS.map(name => [name, this.state[name]]))));
    } catch (e) {
      console.warn('Could not save to localStorage:', e);
    }
  }

  /** Replace the local copy with the server's records. Returns false when the server is unreachable. */
  async syncFromBackend() {
    try {
      const data = await api('/api/data/all');
      if (!data || !Array.isArray(data.students)) return false;
      for (const name of COLLECTIONS) this.state[name] = Array.isArray(data[name]) ? data[name] : [];
      this.saveToStorage();
      this.notify();
      return true;
    } catch {
      return false;
    }
  }

  getAlumni() { return this.state.alumni; }
  getResources() { return this.state.resources; }
  getApplications(studentId) { return studentId ? this.state.applications.filter(row => row.studentId === studentId) : this.state.applications; }
  /** Per-course attendance and assessment detail for one student (from the Attendance and Assessments sheets). */
  getAcademics(studentId) { return this.state.academics.filter(row => row.studentId === studentId); }
  /** Department course summaries: class attendance, CA average and students below the thresholds. */
  getCourses() { return this.state.courses; }

  /**
   * Load the sample data set for everyone: the server imports the sample data workbook into
   * MongoDB. Without a server, the bundled demo cohort is loaded into this browser only.
   */
  async loadSample(fallbackDataset) {
    try {
      await api('/api/data/seed', { method: 'POST', body: {}, timeout: 60000 });
      await this.syncFromBackend();
      return { ok: true, shared: true, students: this.state.students.length, faculty: this.state.faculty.length };
    } catch (error) {
      if (!error.offline) return { ok: false, error: error.message };
      const local = this.loadDataset(fallbackDataset);
      return { ok: true, shared: false, ...local };
    }
  }

  /** One record per student per activity (hackathons, contests, papers, events, certifications, internships, club roles). */
  getAchievements() {
    return this.state.achievements || [];
  }

  // --- Students ---
  getStudents() {
    return this.state.students;
  }

  getStudent(id) {
    return this.state.students.find(s => s.id.toLowerCase() === String(id).toLowerCase());
  }

  saveStudent(student) {
    if (!student.id || !student.name) {
      throw new Error('Student ID and Name are required.');
    }
    const id = student.id.trim().toUpperCase();
    const idx = this.state.students.findIndex(s => s.id === id);
    const initials = student.initials || student.name.split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase();
    const record = {
      id,
      name: student.name.trim(),
      initials,
      program: student.program || 'B.Tech Computer Science',
      section: student.section || 'CSE · A',
      semester: Number(student.semester) || 1,
      mentor: student.mentor || 'Unassigned',
      cgpa: Number(student.cgpa) || 0,
      attendance: Number(student.attendance) || 0,
      cia: Number(student.cia) || 0,
      credits: Number(student.credits) || 0,
      arrears: Number(student.arrears) || 0,
      readiness: Number(student.readiness) || 50,
      status: student.status || (Number(student.attendance) < 75 || Number(student.cia) < 60 ? 'Needs attention' : 'On track'),
      trend: student.trend || '0%',
      skills: Array.isArray(student.skills) ? student.skills : [],
      gaps: Array.isArray(student.gaps) ? student.gaps : [],
      updatedAt: new Date().toISOString()
    };

    if (idx >= 0) {
      this.state.students[idx] = { ...this.state.students[idx], ...record };
    } else {
      record.createdAt = new Date().toISOString();
      this.state.students.push(record);
    }

    this.saveToStorage();
    this.notify();

    // Async sync to backend
    remote('/api/students', 'POST', record);

    return record;
  }

  deleteStudent(id) {
    this.state.students = this.state.students.filter(s => s.id.toLowerCase() !== String(id).toLowerCase());
    this.saveToStorage();
    this.notify();
    remote(`/api/students/${encodeURIComponent(id)}`, 'DELETE');
  }

  // --- Faculty ---
  getFaculty() {
    return this.state.faculty;
  }

  saveFaculty(f) {
    const id = f.id || `faculty:${f.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
    const idx = this.state.faculty.findIndex(item => item.id === id);
    const record = {
      id,
      name: f.name.trim(),
      department: f.department || 'Computer Science',
      courses: Array.isArray(f.courses) ? f.courses : [],
      responsibilities: Array.isArray(f.responsibilities) ? f.responsibilities : []
    };
    if (idx >= 0) {
      this.state.faculty[idx] = { ...this.state.faculty[idx], ...record };
    } else {
      this.state.faculty.push(record);
    }
    this.saveToStorage();
    this.notify();
    remote('/api/faculty', 'POST', record);
    return record;
  }

  // --- Cases ---
  getCases() {
    return this.state.cases;
  }

  saveCase(c) {
    const id = c.id || `CASE-${Date.now().toString().slice(-4)}`;
    const idx = this.state.cases.findIndex(item => item.id === id);
    const record = {
      id,
      studentId: c.studentId || '',
      student: c.student || c.studentName || 'Student',
      type: c.type || 'Academic support',
      priority: c.priority || 'Medium',
      owner: c.owner || 'Unassigned',
      status: c.status || 'Open',
      due: c.due || 'Upcoming',
      evidence: c.evidence || c.reason || 'Case recorded.',
      updatedAt: new Date().toISOString()
    };
    if (idx >= 0) {
      this.state.cases[idx] = { ...this.state.cases[idx], ...record };
    } else {
      this.state.cases.unshift(record);
    }
    this.saveToStorage();
    this.notify();
    remote('/api/cases', 'POST', record);
    return record;
  }

  updateCaseStatus(id, nextStatus) {
    const found = this.state.cases.find(c => c.id === id);
    if (found) {
      found.status = nextStatus;
      found.updatedAt = new Date().toISOString();
      this.saveToStorage();
      this.notify();
      remote('/api/cases', 'POST', found);
    }
    return found;
  }

  // --- Meetings ---
  getMeetings() {
    return this.state.meetings;
  }

  saveMeeting(m) {
    const id = m.id || `MTG-${Date.now().toString().slice(-5)}`;
    const idx = this.state.meetings.findIndex(item => item.id === id);
    const record = {
      id,
      title: m.title || 'Mentoring check-in',
      studentId: m.studentId || '',
      studentName: m.studentName || '',
      date: m.date || new Date().toLocaleDateString(),
      meta: m.meta || m.purpose || 'Academic review',
      owner: m.owner || 'Assigned Tutor',
      status: m.status || 'Scheduled'
    };
    if (idx >= 0) {
      this.state.meetings[idx] = { ...this.state.meetings[idx], ...record };
    } else {
      this.state.meetings.unshift(record);
    }
    this.saveToStorage();
    this.notify();
    remote('/api/meetings', 'POST', record);
    return record;
  }

  // --- Requests ---
  getRequests() {
    return this.state.requests;
  }

  saveRequest(r) {
    const id = r.id || `REQ-${Date.now().toString().slice(-4)}`;
    const idx = this.state.requests.findIndex(item => item.id === id);
    const record = {
      id,
      who: r.who || r.studentName || 'Student',
      studentId: r.studentId || '',
      type: r.type || 'Academic request',
      date: r.date || new Date().toLocaleDateString('en-US', { day: '2-digit', month: 'short' }),
      status: r.status || 'Pending',
      reason: r.reason || '',
      nextAction: r.nextAction || 'Under review'
    };
    if (idx >= 0) {
      this.state.requests[idx] = { ...this.state.requests[idx], ...record };
    } else {
      this.state.requests.unshift(record);
    }
    this.saveToStorage();
    this.notify();
    remote('/api/requests', 'POST', record);
    return record;
  }

  // --- Opportunities ---
  getOpportunities() {
    return this.state.opportunities;
  }

  saveOpportunity(o) {
    const id = o.id || `OPP-${Date.now().toString().slice(-4)}`;
    const idx = this.state.opportunities.findIndex(item => item.id === id || item.name === o.name);
    const record = {
      id,
      name: o.name,
      company: o.company,
      deadline: o.deadline || 'Ongoing',
      skills: Array.isArray(o.skills) ? o.skills : [],
      eligible: Number(o.eligible) || 0
    };
    if (idx >= 0) {
      this.state.opportunities[idx] = { ...this.state.opportunities[idx], ...record };
    } else {
      this.state.opportunities.unshift(record);
    }
    this.saveToStorage();
    this.notify();
    remote('/api/opportunities', 'POST', record);
    return record;
  }

  // --- Batch Import Integration ---
  importBatch(dataset, rows) {
    let count = 0;
    if (dataset === 'students') {
      for (const row of rows) {
        const id = (row.studentId || row.id || '').trim();
        const name = (row.name || row.studentName || '').trim();
        if (!id || !name) continue;
        this.saveStudent({
          id,
          name,
          program: row.program || 'B.Tech Computer Science',
          section: row.section || 'CSE · A',
          semester: Number(row.semester) || 1,
          mentor: row.mentor || 'Unassigned',
          cgpa: Number(row.cgpa) || 0,
          attendance: Number(row.attendance) || 0,
          cia: Number(row.cia) || 0,
          credits: Number(row.credits) || 0,
          arrears: Number(row.arrears) || 0,
          skills: typeof row.skills === 'string' ? row.skills.split(',').map(s => s.trim()) : (Array.isArray(row.skills) ? row.skills : [])
        });
        count++;
      }
    } else if (dataset === 'faculty') {
      for (const row of rows) {
        const id = (row.facultyId || row.id || '').trim();
        const name = (row.name || row.facultyName || '').trim();
        if (!id || !name) continue;
        this.saveFaculty({
          id,
          name,
          department: row.department || 'Computer Science',
          courses: typeof row.courses === 'string' ? row.courses.split(',').map(s => s.trim()) : [],
          responsibilities: typeof row.responsibilities === 'string' ? row.responsibilities.split(',').map(s => s.trim()) : []
        });
        count++;
      }
    } else if (dataset === 'attendance') {
      for (const row of rows) {
        const id = (row.studentId || row.id || '').trim();
        if (!id) continue;
        const student = this.getStudent(id);
        if (student) {
          const val = Number(row.sessionsPresent && row.sessionsHeld ? ((row.sessionsPresent / row.sessionsHeld) * 100).toFixed(1) : (row.attendance ?? student.attendance));
          this.saveStudent({ ...student, attendance: val });
          count++;
        }
      }
    } else if (dataset === 'assessments') {
      for (const row of rows) {
        const id = (row.studentId || row.id || '').trim();
        if (!id) continue;
        const student = this.getStudent(id);
        if (student) {
          const mark = Number(row.mark ?? row.cia ?? student.cia);
          this.saveStudent({ ...student, cia: mark });
          count++;
        }
      }
    }

    // Push to backend
    remote('/api/import', 'POST', { dataset, records: rows });

    return count;
  }

  // --- Reset & Seed ---
  clearAll() {
    this.state.students = [];
    this.state.faculty = [];
    this.state.cases = [];
    this.state.meetings = [];
    this.state.requests = [];
    this.state.opportunities = [];
    this.saveToStorage();
    this.notify();
    remote('/api/data/reset', 'POST');
  }

  /**
   * Replace the working collections with a complete dataset (for example the
   * synthetic demonstration cohort) and mirror it to the backend store.
   */
  loadDataset(dataset = {}) {
    const copy = (rows) => (Array.isArray(rows) ? rows.map((row) => ({ ...row })) : []);
    this.state.students = copy(dataset.students);
    this.state.faculty = copy(dataset.faculty);
    this.state.cases = copy(dataset.cases);
    this.state.meetings = copy(dataset.meetings);
    this.state.requests = copy(dataset.requests);
    this.state.opportunities = copy(dataset.opportunities);
    this.saveToStorage();
    this.notify();
    if (typeof fetch === 'function') {
      remote('/api/data/seed', 'POST', {
          students: this.state.students,
          faculty: this.state.faculty,
          cases: this.state.cases,
          meetings: this.state.meetings,
          requests: this.state.requests,
          opportunities: this.state.opportunities
        });
    }
    return { students: this.state.students.length, faculty: this.state.faculty.length };
  }

  seedSample() {
    this.state.students = [
      { id: '22CS001', name: 'Aarav Menon', initials: 'AM', program: 'B.Tech Computer Science', section: 'CSE · A', semester: 7, mentor: 'Dr. Meera Nair', cgpa: 8.4, attendance: 88, cia: 75, credits: 120, arrears: 0, readiness: 75, status: 'On track', trend: '+2%', skills: ['Python', 'SQL', 'React'], gaps: ['Cloud'] },
      { id: '22CS002', name: 'Ananya Rao', initials: 'AR', program: 'B.Tech Computer Science', section: 'CSE · A', semester: 7, mentor: 'Dr. Meera Nair', cgpa: 9.1, attendance: 94, cia: 88, credits: 124, arrears: 0, readiness: 92, status: 'On track', trend: '+4%', skills: ['Python', 'ML', 'SQL', 'React'], gaps: ['Cloud'] },
      { id: '22CS003', name: 'Ishaan Kumar', initials: 'IK', program: 'B.Tech Computer Science', section: 'CSE · B', semester: 7, mentor: 'Prof. Karthik S', cgpa: 6.9, attendance: 71, cia: 58, credits: 108, arrears: 1, readiness: 55, status: 'Needs attention', trend: '−8%', skills: ['Java', 'SQL'], gaps: ['DSA', 'Communication'] },
      { id: '22CS004', name: 'Diya Joseph', initials: 'DJ', program: 'B.Tech Computer Science', section: 'CSE · A', semester: 7, mentor: 'Dr. Meera Nair', cgpa: 8.7, attendance: 91, cia: 82, credits: 122, arrears: 0, readiness: 84, status: 'On track', trend: '+5%', skills: ['Java', 'React', 'Leadership'], gaps: ['Cloud'] },
      { id: '22CS005', name: 'Rohan Das', initials: 'RD', program: 'B.Tech Computer Science', section: 'CSE · B', semester: 7, mentor: 'Prof. Karthik S', cgpa: 7.5, attendance: 80, cia: 68, credits: 114, arrears: 0, readiness: 68, status: 'On track', trend: '+1%', skills: ['Python', 'Java', 'SQL'], gaps: ['Communication'] }
    ];
    this.state.faculty = [
      { id: 'faculty:karthik-s', name: 'Prof. Karthik S', department: 'Computer Science', courses: ['CS302 · Database Systems', 'CS304 · Computer Networks'], responsibilities: ['Faculty Development Coordinator'] },
      { id: 'faculty:meera-nair', name: 'Dr. Meera Nair', department: 'Computer Science', courses: ['CS401 · Software Engineering'], responsibilities: ['Tutor Coordinator'] }
    ];
    this.saveToStorage();
    this.notify();
    remote('/api/data/seed', 'POST');
  }
}

export const dataStore = new InstitutionalDataStore();

