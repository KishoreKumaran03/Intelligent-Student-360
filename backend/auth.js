/**
 * Accounts and sessions, stored in MongoDB.
 * Passwords are hashed with scrypt; session tokens are random and only their SHA-256 is stored.
 */
import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const SESSION_HOURS = Number(process.env.SESSION_HOURS) || 24;
export const ROLES = ['HOD', 'Tutor', 'Faculty', 'Student', 'Office'];
const STAFF_ROLES = new Set(['HOD', 'Office']);

const fail = (message, status = 400, code) => Object.assign(new Error(message), { status, code });
const hashToken = token => createHash('sha256').update(token).digest('hex');
const initialsOf = name => name.replace(/^(Dr\.|Prof\.)\s*/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const [scheme, saltHex, keyHex] = String(stored || '').split('$');
  if (scheme !== 'scrypt' || !saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length);
  return timingSafeEqual(expected, actual);
}

export function publicUser(user) {
  return { id: user._id, name: user.name, email: user.email, role: user.role, institutionId: user.institutionId || '', initials: user.initials, createdAt: user.createdAt };
}

async function createSession(database, user) {
  const token = randomBytes(32).toString('hex');
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + SESSION_HOURS * 3600 * 1000);
  await database.collection('sessions').insertOne({ _id: hashToken(token), userId: user._id, createdAt, expiresAt });
  return { token, expiresAt: expiresAt.toISOString(), user: publicUser(user) };
}

export function createAuth(getDb) {
  return {
    async signUp({ name, email, role, password, institutionId }) {
      const trimName = String(name || '').trim();
      const trimEmail = String(email || '').trim().toLowerCase();
      if (trimName.length < 2) throw fail('Full name must be at least 2 characters.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimEmail)) throw fail('Enter a valid email address.');
      if (!password || String(password).length < 8) throw fail('Password must be at least 8 characters.');
      if (!ROLES.includes(role)) throw fail('Select a valid role.');
      const database = await getDb();
      const users = database.collection('users');

      let linkedId = '';
      if (role === 'Student') {
        linkedId = String(institutionId || '').trim().toUpperCase();
        if (!linkedId) throw fail('Enter your register number so your account links to your student record.');
        const studentCount = await database.collection('students').estimatedDocumentCount();
        if (studentCount) {
          const record = await database.collection('students').findOne({ id: linkedId });
          if (!record) throw fail(`Register number ${linkedId} is not in the student records. Check it with the department office.`);
        }
        if (await users.findOne({ role: 'Student', institutionId: linkedId })) throw fail('An account already exists for this register number. Sign in instead.', 409);
      }
      // The first HOD or Office account can be created freely; after that, a signed-in HOD must create them.
      if (STAFF_ROLES.has(role) && await users.findOne({ role })) {
        throw fail(`A ${role} account already exists. Ask the existing ${role} to add you.`, 403, 'ROLE_RESTRICTED');
      }

      const user = { _id: `usr_${randomUUID()}`, name: trimName, email: trimEmail, role, institutionId: linkedId, initials: initialsOf(trimName), passwordHash: await hashPassword(String(password)), createdAt: new Date().toISOString() };
      try {
        await users.insertOne(user);
      } catch (error) {
        if (error?.code === 11000) throw fail('An account with this email already exists. Sign in instead.', 409);
        throw error;
      }
      return createSession(database, user);
    },

    async signIn({ email, password }) {
      const trimEmail = String(email || '').trim().toLowerCase();
      if (!trimEmail) throw fail('Enter your email address.');
      if (!password) throw fail('Enter your password.');
      const database = await getDb();
      const user = await database.collection('users').findOne({ email: trimEmail });
      // Same message either way, so the form does not reveal which emails have accounts.
      if (!user || !await verifyPassword(String(password), user.passwordHash)) throw fail('Email or password is incorrect.', 401);
      return createSession(database, user);
    },

    async authenticate(req) {
      const header = String(req.headers.authorization || '');
      const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
      if (!token) return null;
      const database = await getDb();
      const session = await database.collection('sessions').findOne({ _id: hashToken(token) });
      if (!session || session.expiresAt < new Date()) return null;
      const user = await database.collection('users').findOne({ _id: session.userId });
      return user ? { ...publicUser(user), sessionId: session._id } : null;
    },

    async signOut(user) {
      if (!user?.sessionId) return;
      const database = await getDb();
      await database.collection('sessions').deleteOne({ _id: user.sessionId });
    },

    async changePassword(user, { currentPassword, newPassword }) {
      if (!newPassword || String(newPassword).length < 8) throw fail('New password must be at least 8 characters.');
      const database = await getDb();
      const record = await database.collection('users').findOne({ _id: user.id });
      if (!record || !await verifyPassword(String(currentPassword || ''), record.passwordHash)) throw fail('Current password is incorrect.', 401);
      await database.collection('users').updateOne({ _id: user.id }, { $set: { passwordHash: await hashPassword(String(newPassword)) } });
      await database.collection('sessions').deleteMany({ userId: user.id, _id: { $ne: user.sessionId } });
      return { ok: true };
    },

    /** HOD-only: create another account (used for additional HOD and Office staff). */
    async createAccount(actor, input) {
      if (actor?.role !== 'HOD') throw fail('Only the HOD can add staff accounts.', 403);
      const database = await getDb();
      const users = database.collection('users');
      const role = ROLES.includes(input.role) ? input.role : null;
      if (!role) throw fail('Select a valid role.');
      const email = String(input.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail('Enter a valid email address.');
      if (!input.password || String(input.password).length < 8) throw fail('Password must be at least 8 characters.');
      const name = String(input.name || '').trim();
      if (name.length < 2) throw fail('Full name must be at least 2 characters.');
      const user = { _id: `usr_${randomUUID()}`, name, email, role, institutionId: String(input.institutionId || '').trim().toUpperCase(), initials: initialsOf(name), passwordHash: await hashPassword(String(input.password)), createdAt: new Date().toISOString(), createdBy: actor.id };
      try { await users.insertOne(user); } catch (error) { if (error?.code === 11000) throw fail('An account with this email already exists.', 409); throw error; }
      return publicUser(user);
    },

    async listAccounts(actor) {
      if (!['HOD', 'Office'].includes(actor?.role)) throw fail('Only the HOD or Office can list accounts.', 403);
      const database = await getDb();
      return (await database.collection('users').find({}).sort({ createdAt: 1 }).toArray()).map(publicUser);
    }
  };
}
