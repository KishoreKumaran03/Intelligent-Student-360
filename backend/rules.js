/**
 * Who may change what, checked on the server for every shared-state write.
 *
 * The browser checks these rules too, so people see a clear message before they act, but the server
 * has the final say: a write that breaks a rule is refused (403) and the browser goes back to the
 * server's copy. Each accepted change is also described as an activity entry ("Nila Krishnan
 * submitted role request Secretary · GitHub Campus Club"), which the live activity feed shows.
 */

const REGISTER_NUMBER = /\b\d{2}[A-Z]{2}\d{3}\b/g;
const HOD_DECISIONS = new Set(['Approved', 'Rejected', 'Revoked', 'Returned for correction', 'Minutes approved']);
const STUDENT_MAY_SET = new Set(['Cancelled', 'Withdrawn', 'Under review']);
const RECORDER_STATUSES = new Set(['Draft', 'Minutes recorded', 'Submitted for HOD review']);
const STAFF_ONLY_KEYS = new Set(['workflow.cases', 'signals', 'department.formal-meetings', 'reports.student-groups']);

const deny = message => Object.assign(new Error(message), { status: 403, code: 'NOT_ALLOWED' });
const isRecordList = value => Array.isArray(value) && value.every(item => item && typeof item === 'object' && !Array.isArray(item) && item.id != null);
const slug = name => String(name || '').replace(/^(Dr\.|Prof\.|Mr\.|Ms\.|Mrs\.)\s*/i, '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The id the workspace services use for this person (register number for students). */
export function actorIdFor(user) {
  if (user.role === 'Student') return String(user.institutionId || '').toUpperCase();
  if (user.role === 'Office') return 'office:cse';
  return `${user.role.toLowerCase()}:${slug(user.name)}`;
}

/** Records added, changed and removed between two lists of `{ id }` records. */
export function diffRecords(before, after) {
  const was = new Map((isRecordList(before) ? before : []).map(item => [String(item.id), item]));
  const now = new Map((isRecordList(after) ? after : []).map(item => [String(item.id), item]));
  const added = [], changed = [], removed = [];
  for (const [id, item] of now) {
    if (!was.has(id)) added.push(item);
    else if (JSON.stringify(was.get(id)) !== JSON.stringify(item)) changed.push({ before: was.get(id), after: item });
  }
  for (const [id, item] of was) if (!now.has(id)) removed.push(item);
  return { added, changed, removed };
}

/** The student a record is about, when there is one. */
const subjectOf = record => record?.studentId || (record?.personType === 'Student' ? record.personId : undefined) || (record?.assigneeRole === 'Student' ? record.assigneeId : undefined);
const subjectName = record => record?.studentName || record?.personName || record?.who || record?.assigneeName || '';
const changedFields = ({ before, after }) => [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(field => JSON.stringify(before[field]) !== JSON.stringify(after[field]));

/* ------------------------------------------------------------------ per-key rules */

function studentOwnRecords(change, ctx) {
  const { added, changed, removed } = change;
  if (removed.length) throw deny('Students cannot delete shared records.');
  for (const item of added) if (subjectOf(item) !== ctx.me) throw deny('You can only add records about yourself.');
  for (const pair of changed) {
    if (subjectOf(pair.before) !== ctx.me) throw deny('You can only change your own records.');
    if (pair.after.status !== pair.before.status && !STUDENT_MAY_SET.has(pair.after.status)) throw deny(`Only staff can mark this "${pair.after.status}".`);
  }
}

const RULES = {
  'institution.role-assignments'(change, ctx) {
    if (ctx.role === 'HOD') return;
    if (ctx.role !== 'Student') throw deny('Only the HOD assigns club and faculty roles.');
    studentOwnRecords(change, ctx);
    for (const item of change.added) if (item.personType !== 'Student' || item.status !== 'Pending HOD approval') throw deny('A student can only request a responsibility; the HOD approves it.');
    for (const pair of change.changed) if (pair.before.status !== 'Pending HOD approval') throw deny('Only a pending request can be withdrawn.');
  },
  'resource.reservations': bookingRule('Requested'),
  'student.event-reservations': bookingRule('Pending Approval'),
  'workflow.requests'(change, ctx) {
    if (ctx.role === 'Student') return studentOwnRecords(change, ctx);
    if (change.removed.length && ctx.role !== 'HOD' && ctx.role !== 'Office') throw deny('Only the HOD or Office can delete requests.');
  },
  'workflow.meetings'(change, ctx) {
    if (ctx.role !== 'Student') return;
    studentOwnRecords(change, ctx);
    for (const item of change.added) if (item.status !== 'Requested') throw deny('Students can request a meeting; staff schedule it.');
  },
  async 'department.formal-meetings'(change, ctx) {
    if (ctx.role === 'HOD') return;
    if (change.added.length || change.removed.length) throw deny('Only the HOD can add or remove formal meetings.');
    if (!await ctx.holdsAssignment('Department Meeting Recorder')) throw deny('Only the approved Department Meeting Recorder can enter formal minutes.');
    for (const pair of change.changed) {
      if (pair.before.recorderRole !== ctx.role || pair.before.recorderId !== ctx.me) throw deny('You are not the recorder for this meeting.');
      if (!RECORDER_STATUSES.has(pair.after.status)) throw deny('Only the HOD can approve or return minutes.');
    }
  },
  'department.work.assignments'(change, ctx) {
    if (ctx.role === 'HOD' || ctx.role === 'Office') return;
    if (change.added.length || change.removed.length) throw deny('Only the HOD assigns department work.');
    for (const pair of change.changed) if (pair.before.assigneeId !== ctx.me) throw deny('You can only update work assigned to you.');
  },
  // Saved student groups (Reports & Data): staff only; you change your own, the HOD can change any.
  'reports.student-groups'(change, ctx) {
    if (ctx.role === 'Student') throw deny('Only staff can save student groups.');
    if (ctx.role === 'HOD') return;
    for (const item of change.added) if (item.ownerId !== ctx.user.id) throw deny('A new group must be saved under your own name.');
    for (const pair of change.changed) if (pair.before.ownerId !== ctx.user.id || pair.after.ownerId !== ctx.user.id) throw deny('Only the person who created this group, or the HOD, can change it.');
    for (const item of change.removed) if (item.ownerId !== ctx.user.id) throw deny('Only the person who created this group, or the HOD, can delete it.');
  },
  notifications(change, ctx) {
    if (ctx.role === 'HOD') return;
    if (change.removed.length) throw deny('Notifications cannot be deleted; dismiss them instead.');
    for (const pair of change.changed) if (changedFields(pair).some(field => field !== 'readAt' && field !== 'dismissedAt')) throw deny('A notification cannot be edited after it is sent.');
  },
  'workflow.audit'(change) {
    if (change.changed.length || change.removed.length) throw deny('The audit trail is append-only.');
  },
};

function bookingRule(pending) {
  return (change, ctx) => {
    if (ctx.role === 'HOD') return;
    if (ctx.role === 'Student') {
      studentOwnRecords(change, ctx);
      for (const item of change.added) if (item.status !== pending) throw deny('New bookings wait for the HOD.');
      return;
    }
    for (const pair of change.changed) if (pair.after.status !== pair.before.status && HOD_DECISIONS.has(pair.after.status)) throw deny('Only the HOD can approve or reject bookings.');
    if (change.added.length || change.removed.length) throw deny('Only students book spaces; only the HOD reviews them.');
  };
}

/* ------------------------------------------------------------------ activity descriptions */

const LABELS = {
  'institution.role-assignments': ['role request', r => [r.assignment, r.group].filter(Boolean).join(' · ')],
  'resource.reservations': ['lab booking', r => [r.resourceName, r.date, r.slot].filter(Boolean).join(' · ')],
  'student.event-reservations': ['event-space booking', r => [r.event, r.venue, r.date].filter(Boolean).join(' · ')],
  'workflow.requests': ['request', r => [r.type, r.id].filter(Boolean).join(' ')],
  'workflow.meetings': ['meeting', r => r.title || r.purpose || r.topic || r.id],
  'workflow.cases': ['support case', r => r.title || r.summary || r.id],
  'department.formal-meetings': ['formal meeting', r => r.title || r.id],
  'department.work.assignments': ['work assignment', r => r.title || r.id],
};
const VERBS = { Approved: 'approved', Rejected: 'rejected', Cancelled: 'cancelled', Withdrawn: 'withdrew', Revoked: 'revoked', Completed: 'completed', Scheduled: 'scheduled', 'Submitted for HOD review': 'submitted minutes for', 'Minutes recorded': 'recorded minutes for', 'Needs information': 'asked for more information on', 'Returned for correction': 'returned', Escalated: 'escalated' };

function describe(key, change, user) {
  const label = LABELS[key];
  if (!label) return [];
  const [noun, titleOf] = label;
  const entry = (record, verb, status) => {
    const who = subjectName(record);
    const forWhom = who && who !== user.name ? ` for ${who}` : '';
    return { key, recordId: String(record.id), subject: subjectOf(record) || null, status: status || record.status || '', text: `${user.name} ${verb} ${noun} ${titleOf(record) || record.id}${forWhom}` };
  };
  return [
    ...change.added.map(record => entry(record, /pending|requested|submitted/i.test(record.status || '') ? 'submitted' : 'created')),
    ...change.changed.map(({ before, after }) => after.status !== before.status
      ? entry(after, VERBS[after.status] || `moved to "${after.status}" the`, after.status)
      : entry(after, 'updated')),
    ...change.removed.map(record => entry(record, 'removed')),
  ];
}

/** Records the real decision-maker on approvals, instead of whatever name the browser sent. */
function stamp(change, user, after) {
  if (!change.changed.length || !isRecordList(after)) return after;
  const decided = new Map();
  for (const { before, after: item } of change.changed) {
    if (item.status === before.status) continue;
    const next = { ...item };
    for (const field of ['approvedBy', 'reviewedBy', 'revokedBy', 'decidedBy']) if (field in next && next[field] !== before[field]) next[field] = user.name;
    decided.set(String(item.id), next);
  }
  return decided.size ? after.map(item => decided.get(String(item.id)) || item) : after;
}

/**
 * Check one write. `before` is the server's current value, `after` the value about to be stored
 * (already merged with other people's edits). Returns the value to store and the activity entries,
 * or throws a 403 error that explains the rule.
 */
export async function checkStateWrite({ key, user, before, after, lookup }) {
  const role = user.role;
  const me = actorIdFor(user);
  if (role === 'Student') {
    const others = [...String(key).matchAll(REGISTER_NUMBER)].map(match => match[0]).filter(id => id !== me);
    if (others.length) throw deny('You can only change your own records.');
    if (STAFF_ONLY_KEYS.has(key)) throw deny('Only staff can change these records.');
  }
  if (!isRecordList(after) && !isRecordList(before)) {
    if (role === 'Student' && !String(key).includes(me) && !String(key).startsWith('student.') && before !== undefined) throw deny('Only staff can change these records.');
    return { value: after, activity: [] };
  }
  const change = diffRecords(before, after);
  const ctx = {
    role, me, user,
    async holdsAssignment(assignment) {
      const rows = await lookup('institution.role-assignments');
      return Array.isArray(rows) && rows.some(row => row.status === 'Approved' && row.assignment === assignment && (row.personId === me || row.personName === user.name));
    },
  };
  const rule = RULES[key];
  if (rule) await rule(change, ctx);
  else if (role === 'Student' && (change.added.length || change.changed.length || change.removed.length)) studentOwnRecords(change, ctx);
  return { value: stamp(change, user, after), activity: describe(key, change, user) };
}

/** Which activity entries a person may see. */
export function canSeeActivity(entry, user) {
  if (user.role !== 'Student') return true;
  return entry.userId === user.id || (entry.subject && entry.subject === actorIdFor(user));
}
