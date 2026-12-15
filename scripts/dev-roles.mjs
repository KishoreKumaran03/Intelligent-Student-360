/**
 * Start the API and one frontend per role, so four people can work side by side:
 *
 *   http://localhost:3000  HOD
 *   http://localhost:3001  Faculty (meeting minutes recorder)
 *   http://localhost:3002  Student
 *   http://localhost:3003  Tutor
 *   http://localhost:4000  API (MongoDB)
 *
 * Each port is a separate browser origin, so each keeps its own sign-in. All share one database.
 * Run with `npm run dev:roles`; stop with Ctrl+C.
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const vite = join(root, 'node_modules', 'vite', 'bin', 'vite.js');
const colours = { api: 36, hod: 35, faculty: 33, student: 32, tutor: 34 };

const tasks = [
  ['api', [process.execPath, '--env-file-if-exists=.env', 'backend/server.js']],
  ['hod', [process.execPath, vite, '--port', '3000', '--strictPort', '--mode', 'hod']],
  ['faculty', [process.execPath, vite, '--port', '3001', '--strictPort', '--mode', 'faculty']],
  ['student', [process.execPath, vite, '--port', '3002', '--strictPort', '--mode', 'student']],
  ['tutor', [process.execPath, vite, '--port', '3003', '--strictPort', '--mode', 'tutor']],
];

const children = [];
let stopping = false;
const stop = code => {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (!child.killed) child.kill();
  setTimeout(() => process.exit(code), 300);
};

for (const [name, [command, ...args]] of tasks) {
  const child = spawn(command, args, { cwd: root, env: { ...process.env, FORCE_COLOR: '1' } });
  const prefix = `\x1b[${colours[name]}m[${name.padEnd(7)}]\x1b[0m `;
  const relay = stream => stream.on('data', chunk => { for (const line of String(chunk).split(/\r?\n/)) if (line.trim()) process.stdout.write(prefix + line + '\n'); });
  relay(child.stdout);
  relay(child.stderr);
  child.on('exit', code => { if (!stopping) { process.stdout.write(`${prefix}stopped (exit ${code}). Stopping the others.\n`); stop(code || 1); } });
  children.push(child);
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
console.log('HOD http://localhost:3000 · Faculty http://localhost:3001 · Student http://localhost:3002 · Tutor http://localhost:3003 · API http://localhost:4000');
