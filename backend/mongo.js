/**
 * MongoDB connection and collection setup.
 *
 * Configure with MONGODB_URI (default mongodb://127.0.0.1:27017) and
 * MONGODB_DB (default intelligent_student_360).
 */
import { MongoClient } from 'mongodb';

export const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
export const MONGODB_DB = process.env.MONGODB_DB || 'intelligent_student_360';

/** Record collections keyed by the application `id` field. */
export const ENTITY_COLLECTIONS = [
  'students', 'faculty', 'cases', 'meetings', 'requests', 'opportunities', 'resources',
  'reservations', 'events', 'imports', 'alumni', 'applications', 'attendance', 'assessments', 'achievements'
];

/** Collections returned by GET /api/data/all (raw attendance and assessment rows are fetched per student). */
export const SNAPSHOT_COLLECTIONS = ['students', 'faculty', 'cases', 'meetings', 'requests', 'opportunities', 'resources', 'alumni', 'applications', 'achievements'];

let client = null;
let database = null;
let connecting = null;

export async function connect() {
  if (database) return database;
  if (connecting) return connecting;
  connecting = (async () => {
    const next = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 4000, appName: 'intelligent-student-360' });
    await next.connect();
    const db = next.db(MONGODB_DB);
    await ensureIndexes(db);
    client = next;
    database = db;
    return db;
  })();
  try {
    return await connecting;
  } finally {
    connecting = null;
  }
}

export function isConnected() {
  return Boolean(database);
}

export async function getDb() {
  return database || connect();
}

export async function close() {
  if (client) await client.close();
  client = null;
  database = null;
}

async function ensureIndexes(db) {
  await Promise.all(ENTITY_COLLECTIONS.map(name => db.collection(name).createIndex({ id: 1 }, { unique: true, name: 'id_unique' })));
  await db.collection('attendance').createIndex({ studentId: 1, courseCode: 1, date: 1 }, { name: 'student_course_date' });
  await db.collection('assessments').createIndex({ studentId: 1, courseCode: 1 }, { name: 'student_course' });
  await db.collection('applications').createIndex({ studentId: 1 }, { name: 'student' });
  await db.collection('app_state').createIndex({ seq: 1 }, { name: 'seq' });
  await db.collection('collection_meta').createIndex({ seq: 1 }, { name: 'seq' });
  await db.collection('users').createIndex({ email: 1 }, { unique: true, name: 'email_unique' });
  await db.collection('users').createIndex({ institutionId: 1 }, { name: 'institution_id', sparse: true });
  await db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'session_ttl' });
}

/** Monotonic change counter shared by every write; clients poll for changes after a given value. */
export async function nextSeq(db) {
  const result = await db.collection('counters').findOneAndUpdate(
    { _id: 'changes' },
    { $inc: { value: 1 } },
    { upsert: true, returnDocument: 'after' }
  );
  return result.value;
}

export async function currentSeq(db) {
  const doc = await db.collection('counters').findOne({ _id: 'changes' });
  return doc?.value || 0;
}
