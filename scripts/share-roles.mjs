/**
 * Share the four role portals over the internet with Cloudflare quick tunnels (no account, no router
 * port forwarding). Start the portals first with `npm run dev:roles`, then in a second terminal:
 *
 *   npm run share
 *
 * Each portal gets its own https://<random>.trycloudflare.com address, printed below. The links work
 * while this command and `npm run dev:roles` keep running, and change every time you start it again.
 * Needs cloudflared (winget install --id Cloudflare.cloudflared) and a DNS server that resolves
 * trycloudflare.com (some internet providers' DNS refuses it; 1.1.1.1 works).
 */
import { spawn } from 'node:child_process';
import { lookup } from 'node:dns/promises';

const PORTALS = [[3000, 'HOD'], [3001, 'Faculty'], [3002, 'Student'], [3003, 'Tutor']];
const only = process.argv.slice(2).map(Number).filter(Boolean);
const chosen = only.length ? PORTALS.filter(([port]) => only.includes(port)) : PORTALS;

try { await lookup('api.trycloudflare.com'); }
catch {
  console.error('This PC cannot look up api.trycloudflare.com: your DNS server refuses it.\nSwitch DNS to 1.1.1.1 (PowerShell as administrator):\n  Set-DnsClientServerAddress -InterfaceAlias "Wi-Fi" -ServerAddresses 1.1.1.1,1.0.0.1\nThen run npm run share again.');
  process.exit(1);
}

for (const [port] of chosen) {
  try { await fetch(`http://localhost:${port}/`, { signal: AbortSignal.timeout(3000) }); }
  catch { console.error(`Nothing is answering on http://localhost:${port}. Start the portals first: npm run dev:roles`); process.exit(1); }
}

const children = [];
const links = new Map();
const stop = code => { for (const child of children) child.kill(); setTimeout(() => process.exit(code), 300); };
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

for (const [port, role] of chosen) {
  const child = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://localhost:${port}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  const read = chunk => {
    const match = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(String(chunk));
    if (match && !links.has(port) && !match[0].startsWith('https://api.')) {
      links.set(port, match[0]);
      if (links.size === chosen.length) {
        console.log('\nShare these links (they work while this window and npm run dev:roles stay open):\n');
        for (const [p, r] of chosen) console.log(`  ${r.padEnd(8)} ${links.get(p)}   (local http://localhost:${p})`);
        console.log('\nSign-in details for each role are in demo-accounts.local.md. Press Ctrl+C to stop sharing.');
      }
    }
  };
  child.stdout.on('data', read);
  child.stderr.on('data', read);
  child.on('error', () => { console.error('cloudflared is not installed. Install it with: winget install --id Cloudflare.cloudflared'); stop(1); });
  child.on('exit', code => { if (!links.has(port)) { console.error(`The ${role} tunnel stopped before it got a link (exit ${code}).`); stop(1); } });
}
console.log(`Opening ${chosen.length} tunnel${chosen.length === 1 ? '' : 's'}…`);
