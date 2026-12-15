/**
 * Database maintenance commands.
 *
 *   npm run db:status                 Connection and record counts
 *   npm run db:seed                   Load sample-data/Intelligent_Student_360_Sample_Data.xlsx
 *   npm run db:import -- <file.xlsx>  Validate and load a filled-in data collection workbook
 *   npm run db:validate -- <file.xlsx> Validate a workbook without changing the database
 *   npm run db:reset                  Delete all records and shared workspace state (asks first)
 *   npm run accounts:demo             Create (or reset) the four role demo accounts with new passwords; writes demo-accounts.local.md
 *   npm run accounts:demo:docker      Give the Docker database (http://localhost:8080) the same accounts and passwords
 *
 * Options: --docker targets the Docker MongoDB (127.0.0.1:MONGO_HOST_PORT, default 27018) instead of the
 * local one; --keep reuses the passwords already in demo-accounts.local.md instead of issuing new ones.
 */
import { createInterface } from 'node:readline/promises';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The database address is read when mongo.js loads, so choose it before importing the database modules.
if (process.argv.includes('--docker')) process.env.MONGODB_URI = `mongodb://127.0.0.1:${process.env.MONGO_HOST_PORT || '27018'}`;
const { db } = await import('./db.js');
const { close, MONGODB_DB, MONGODB_URI } = await import('./mongo.js');
const { importWorkbookFile, SAMPLE_WORKBOOK } = await import('./importWorkbook.js');
const { hashPassword } = await import('./auth.js');

const ACCOUNTS_FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'demo-accounts.local.md');
const DOCKER_URL = `http://localhost:${process.env.WEB_HOST_PORT || '8080'}`;

/** Passwords already written to demo-accounts.local.md, by email. */
function savedPasswords() {
  if (!existsSync(ACCOUNTS_FILE)) return new Map();
  const rows = readFileSync(ACCOUNTS_FILE, 'utf8').split(/\r?\n/).filter(line => line.startsWith('|') && line.includes('@'));
  return new Map(rows.map(line => {
    const cells = line.split('|').map(cell => cell.trim());
    const email = cells.find(cell => /^[^\s@]+@[^\s@]+$/.test(cell));
    const password = cells.map(cell => /^`(.+)`$/.exec(cell)?.[1]).find(Boolean);
    return [email, password];
  }).filter(([email, password]) => email && password));
}

// One account per role, matching the department personas the workspace uses. The student has no club role yet.
const DEMO_ACCOUNTS = [
  { port: 3000, role: 'HOD', name: 'Dr. Priya Nair', email: 'priya.nair@cse.example.edu', does: 'Approves club roles, requests and lab or event bookings; oversees the department.' },
  { port: 3001, role: 'Faculty', name: 'Prof. Karthik S', email: 'karthik.s@cse.example.edu', does: 'Teaches CS302 and CS304; approved Department Meeting Recorder, so can record meeting minutes.' },
  { port: 3002, role: 'Student', name: 'Nila Krishnan', email: 'nila.krishnan@student.example.edu', institutionId: '22CS009', does: 'Register number 22CS009, CSE A, Semester 7. No club role yet: can request one (My Requests, then My Responsibilities).' },
  { port: 3003, role: 'Tutor', name: 'Dr. Meera Nair', email: 'meera.nair@cse.example.edu', does: 'Tutor for CSE A, including Nila. Reviews student requests and schedules mentoring meetings.' },
];

const [command, ...args] = process.argv.slice(2).filter(arg => arg !== '--docker' && arg !== '--keep');

function report(result) {
  console.log(`\nRows read: ${Object.entries(result.summary).map(([name, count]) => `${name} ${count}`).join(', ')}`);
  for (const warning of result.warnings) console.log(`  warning  ${warning.sheet}${warning.row ? ` row ${warning.row}` : ''}: ${warning.message}`);
  for (const error of result.errors.slice(0, 50)) console.log(`  error    ${error.sheet}${error.row ? ` row ${error.row}` : ''}: ${error.message}`);
  if (result.errors.length > 50) console.log(`  ... and ${result.errors.length - 50} more errors`);
}

async function main() {
  if (!await db.init()) throw new Error(`Cannot reach MongoDB at ${MONGODB_URI}: ${db.lastError}`);
  console.log(`Connected to ${MONGODB_URI} (database "${MONGODB_DB}").`);

  if (command === 'status') {
    console.log(await db.counts());
  } else if (command === 'seed' || command === 'import' || command === 'validate') {
    const file = command === 'seed' ? SAMPLE_WORKBOOK : resolve(args[0] || '');
    if (command !== 'seed' && !args[0]) throw new Error('Give the path to an .xlsx workbook.');
    console.log(`${command === 'validate' ? 'Validating' : 'Importing'} ${file}`);
    const result = await importWorkbookFile(db, file, { dryRun: command === 'validate' });
    report(result);
    if (!result.ok) { process.exitCode = 1; console.log('\nNothing was imported. Fix the errors above and run the command again.'); return; }
    console.log(result.imported ? `\nImported. ${JSON.stringify(result.loaded)}` : '\nValid. Nothing was changed (validate only).');
  } else if (command === 'demo-accounts') {
    const keep = process.argv.includes('--keep');
    const docker = process.argv.includes('--docker');
    const saved = keep ? savedPasswords() : new Map();
    const database = await db.db();
    const users = database.collection('users');
    const rows = [];
    for (const account of DEMO_ACCOUNTS) {
      if (account.institutionId && !await database.collection('students').findOne({ id: account.institutionId })) throw new Error(`Student ${account.institutionId} is not in the database. ${docker ? 'Start Docker once so it loads the sample data, then try again.' : 'Run npm run db:seed first.'}`);
      const password = saved.get(account.email) || `${randomBytes(6).toString('base64url')}-${randomBytes(4).toString('hex')}`;
      const initials = account.name.replace(/^(Dr\.|Prof\.)\s*/, '').split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
      const existing = await users.findOne({ email: account.email });
      const fields = { name: account.name, role: account.role, institutionId: account.institutionId || '', initials, passwordHash: await hashPassword(password) };
      if (existing) {
        await users.updateOne({ _id: existing._id }, { $set: fields });
        await database.collection('sessions').deleteMany({ userId: existing._id });
      } else {
        await users.insertOne({ _id: `usr_${randomUUID()}`, email: account.email, createdAt: new Date().toISOString(), ...fields });
      }
      rows.push({ ...account, password, created: !existing, reused: saved.has(account.email) });
    }
    for (const row of rows) console.log(`${row.created ? 'Created' : 'Reset  '} ${row.role.padEnd(8)} ${row.name.padEnd(17)} ${row.email}${row.reused ? ' (same password as before)' : ''}`);
    console.log(`\nDatabase: ${MONGODB_URI} (${docker ? `Docker, ${DOCKER_URL}` : 'local, ports 3000-3003'})`);
    const allReused = rows.every(row => row.reused);
    {
      writeFileSync(ACCOUNTS_FILE, [
        '# Demo accounts (local only, do not share or commit)',
        '',
        `Updated ${new Date().toISOString()}. The same accounts work in both setups once each database has them:`,
        '',
        '- **Local** (`npm run dev:roles`): each role has its own address, listed below. `npm run accounts:demo` issues new passwords here.',
        `- **Docker** (\`docker compose up --build -d\`): everyone signs in at ${DOCKER_URL}. Run \`npm run accounts:demo:docker\` to give Docker these same passwords. One browser keeps one sign-in per address, so use a separate window (a private window or another browser) for each person.`,
        '',
        '| Role | Name | Email | Password | Local address |',
        '| --- | --- | --- | --- | --- |',
        ...rows.map(row => `| ${row.role} | ${row.name} | ${row.email} | \`${row.password}\` | http://localhost:${row.port} |`),
        '',
        ...rows.map(row => `- **${row.role}:** ${row.does}`),
        '',
      ].join('\n'));
      console.log(`Sign-in details ${allReused ? '(passwords unchanged) ' : ''}written to ${ACCOUNTS_FILE}`);
      if (!allReused) console.log(docker
        ? 'The local database does not have these passwords yet: run npm run accounts:demo -- --keep to copy them there.'
        : `If you use Docker (${DOCKER_URL}), run npm run accounts:demo:docker to copy these passwords there.`);
    }
  } else if (command === 'reset') {
    if (!args.includes('--yes')) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const answer = await rl.question(`Delete ALL records and shared state in "${MONGODB_DB}"? Accounts are kept. Type "delete" to confirm: `);
      rl.close();
      if (answer.trim() !== 'delete') { console.log('Cancelled.'); return; }
    }
    console.log(await db.clearAll());
  } else {
    console.log('Commands: status | seed | import <file.xlsx> | validate <file.xlsx> | reset | demo-accounts');
    process.exitCode = 1;
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => close());
