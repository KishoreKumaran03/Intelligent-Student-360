import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Eye, EyeOff, GraduationCap, BookOpen, Lock, Mail, Moon, Sun, UserRound, Users, ShieldCheck, Sparkles, ClipboardCheck } from 'lucide-react';
import { authService, ROLE_DEFAULTS } from '../services/authService';
import '../styles/auth.css';

// ── Password strength ──────────────────────────────────────────
function passwordStrength(pw) {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 6)  score++;
  if (pw.length >= 10) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return Math.min(4, Math.max(0, Math.round(score * 4 / 5)));
}

const STRENGTH_LABELS = ['', 'Weak', 'Fair', 'Good', 'Strong'];
const STRENGTH_CLASSES = ['', 'active-weak', 'active-fair', 'active-good', 'active-strong'];

function StrengthBar({ value }) {
  const cls = STRENGTH_CLASSES[value] || '';
  return (
    <div className="auth-strength">
      <div className="auth-strength-bars">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className={`auth-strength-bar ${i <= value ? cls : ''}`} />
        ))}
      </div>
      <span className={`auth-strength-label level-${value}`}>
        {value > 0 ? STRENGTH_LABELS[value] : ''}
      </span>
    </div>
  );
}

// ── Role picker ───────────────────────────────────────────────
const ROLES = [
  { key: 'HOD',     icon: ShieldCheck, label: 'HOD' },
  { key: 'Tutor',   icon: Users,       label: 'Tutor' },
  { key: 'Faculty', icon: BookOpen,    label: 'Faculty' },
  { key: 'Student', icon: GraduationCap, label: 'Student' },
  { key: 'Office',  icon: ClipboardCheck, label: 'Office' },
];

function RolePicker({ value, onChange }) {
  return (
    <div className="auth-role-grid">
      {ROLES.map(({ key, icon: Icon, label }) => {
        const def = ROLE_DEFAULTS[key];
        const selected = value === key;
        return (
          <button
            key={key}
            type="button"
            className={`auth-role-pill${selected ? ' selected' : ''}`}
            onClick={() => onChange(key)}
          >
            <div className="auth-role-dot" style={selected ? { background: def.bg, color: def.color } : undefined}>
              <Icon size={13} />
            </div>
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ── Flowing background ────────────────────────────────────────
// A ribbon of thin lines rising from the lower left, passing behind the sign-in card and
// leaving at the upper right. The lines undulate continuously, like cloth in a slow wind,
// and light pulses travel along some of them. Motion stops for people who ask for reduced
// motion and pauses while the tab is hidden. Purely decorative.
const RIBBON_LINES = 58;
const PULSE_EVERY = 7; // every seventh line carries a travelling light pulse

function ribbonPath(index, time) {
  const o = index * 4.2;
  const p = index * 0.11;
  // Each control point sways on its own slow sine, phase-shifted per line, so the band ripples.
  const w1 = Math.sin(time * 0.55 + p) * 34;
  const w2 = Math.sin(time * 0.42 + p * 1.6 + 1.3) * 46;
  const w3 = Math.cos(time * 0.37 + p * 1.2 + 0.4) * 52;
  const w4 = Math.sin(time * 0.48 + p * 0.8 + 2.1) * 40;
  return `M ${410 + o + w1 * 0.3} 1090 C ${420 + o * 1.05 + w1} 730, ${450 + o * 0.95 + w2} ${470 - o * 0.2 + w2 * 0.35}, ${730 + o * 0.3 + w3 * 0.4} ${350 - o * 0.5 + w3} S ${1220 + o * 0.15 + w4 * 0.5} ${190 - o * 0.9 + w4}, 1740 ${-170 + o * 0.95 + w1 * 0.6}`;
}

function FlowRibbon() {
  const groupRef = useRef(null);
  const initial = useMemo(() => Array.from({ length: RIBBON_LINES }, (_, index) => ribbonPath(index, 0)), []);

  useEffect(() => {
    const group = groupRef.current;
    if (!group) return undefined;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let last = 0;
    const started = performance.now();
    const paths = [...group.querySelectorAll('path')];
    const draw = now => {
      frame = requestAnimationFrame(draw);
      if (now - last < 33) return; // about 30 frames a second is plenty for a slow wave
      last = now;
      const time = (now - started) / 1000;
      for (let index = 0; index < paths.length; index += 1) paths[index].setAttribute('d', ribbonPath(index < RIBBON_LINES ? index : (index - RIBBON_LINES) * PULSE_EVERY + 3, time));
    };
    const start = () => { if (!frame && !reduced?.matches && !document.hidden) frame = requestAnimationFrame(draw); };
    const stop = () => { cancelAnimationFrame(frame); frame = 0; };
    const onVisibility = () => (document.hidden ? stop() : start());
    const onMotion = () => (reduced.matches ? stop() : start());
    start();
    document.addEventListener('visibilitychange', onVisibility);
    reduced?.addEventListener?.('change', onMotion);
    return () => { stop(); document.removeEventListener('visibilitychange', onVisibility); reduced?.removeEventListener?.('change', onMotion); };
  }, []);

  return (
    <svg className="auth-flow" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="auth-flow-stroke" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" className="auth-flow-a" />
          <stop offset="45%" className="auth-flow-b" />
          <stop offset="100%" className="auth-flow-c" />
        </linearGradient>
      </defs>
      <g ref={groupRef} fill="none">
        <g className="auth-flow-lines" stroke="url(#auth-flow-stroke)">
          {initial.map((d, index) => <path key={index} d={d} className={index % 3 === 1 ? 'grey' : undefined} style={{ opacity: 0.4 + 0.55 * Math.abs(Math.sin(index * 0.29)) }} />)}
        </g>
        <g className="auth-flow-pulses">
          {initial.filter((_, index) => index % PULSE_EVERY === 3).map((d, index) => <path key={index} d={d} pathLength="100" style={{ animationDelay: `${-index * 1.7}s`, animationDuration: `${7 + (index % 3) * 1.5}s` }} />)}
        </g>
      </g>
    </svg>
  );
}

// ── Story panel ───────────────────────────────────────────────
const FEATURES = [
  { icon: ShieldCheck, tone: 'green', title: 'Role-based access', desc: 'HOD, Tutor, Faculty, Student and Office workspaces, each scoped to your role.' },
  { icon: BookOpen, tone: 'blue', title: 'Academic intelligence', desc: 'Course health, attendance, CIA scores and progression at a glance.' },
  { icon: Users, tone: 'violet', title: 'Student journeys', desc: 'Roadmaps, competency evidence, cases and mentoring in one connected view.' },
  { icon: Sparkles, tone: 'amber', title: 'Built-in help assistant', desc: 'Answers common questions on requests, bookings, minutes and reports, for your role.' },
];

function AuthHero() {
  return (
    <section className="auth-hero" aria-label="About Intelligent Student 360">
      <div className="auth-hero-badge"><span className="auth-hero-badge-dot" />INTELLIGENT STUDENT 360</div>
      <h2>One platform for the <span>entire student journey</span></h2>
      <p>
        Admissions to alumni: academic progress, mentoring, placement readiness, case management and
        institutional intelligence in a single evidence-linked workspace.
      </p>
      <ol className="auth-feature-flow">
        {FEATURES.map(({ icon: Icon, tone, title, desc }) => (
          <li key={title}>
            <span className={`auth-feature-icon tone-${tone}`}><Icon size={18} /></span>
            <div><b>{title}</b><p>{desc}</p></div>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ── Sign In form ──────────────────────────────────────────────
function SignInForm({ onSuccess, onSwitch }) {
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw]     = useState(false);
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const result = await authService.signIn({ email, password });
    setLoading(false);
    if (result.ok) {
      onSuccess(result.session);
    } else {
      setError(result.error);
    }
  };

  return (
    <>
      <div className="auth-heading">
        <span className="auth-badge">{PORTAL_ROLE ? `${PORTAL_ROLE.toUpperCase()} PORTAL` : 'WORKSPACE ACCESS'}</span>
        <h1>Welcome back</h1>
        <p>Sign in to your Intelligent Student 360 workspace.</p>
      </div>

      {error && (
        <div className="auth-error-banner">
          <AlertCircle size={15} />
          {error}
        </div>
      )}

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <div className="auth-field">
          <label htmlFor="signin-email">Email address</label>
          <div className="auth-input-wrap"><Mail size={17} />
          <input
            id="signin-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="you@institution.edu"
            className={error ? 'error' : ''}
            required
          />
          </div>
        </div>

        <div className="auth-field">
          <label htmlFor="signin-pw">Password</label>
          <div className="auth-password-wrap auth-input-wrap"><Lock size={17} />
            <input
              id="signin-pw"
              type={showPw ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Enter your password"
              className={error ? 'error' : ''}
              required
            />
            <button
              type="button"
              className="auth-password-toggle"
              aria-label={showPw ? 'Hide password' : 'Show password'}
              onClick={() => setShowPw(v => !v)}
            >
              {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </div>

        <button type="submit" className="auth-submit" disabled={loading}>
          {loading ? <span className="auth-submit-spinner" /> : null}
          {loading ? 'Signing in…' : 'Sign in to workspace'}
          {!loading && <ArrowRight size={17} />}
        </button>
      </form>

      <div className="auth-toggle">
        Don't have an account?
        <button type="button" onClick={onSwitch}>Create account</button>
      </div>
    </>
  );
}

// ── Sign Up form ──────────────────────────────────────────────
function SignUpForm({ onSuccess, onSwitch }) {
  const [name, setName]             = useState('');
  const [email, setEmail]           = useState('');
  const [role, setRole]             = useState('');
  const [institutionId, setInstId]  = useState('');
  const [password, setPassword]     = useState('');
  const [showPw, setShowPw]         = useState(false);
  const [agreed, setAgreed]         = useState(false);
  const [error, setError]           = useState('');
  const [loading, setLoading]       = useState(false);
  const strength = passwordStrength(password);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!role) { setError('Please select your role.'); return; }
    if (!agreed) { setError('Please accept the terms to continue.'); return; }
    setLoading(true);
    const result = await authService.signUp({ name, email, role, password, institutionId });
    setLoading(false);
    if (result.ok) {
      onSuccess(result.session);
    } else {
      setError(result.error);
    }
  };

  return (
    <>
      <div className="auth-heading">
        <span className="auth-badge">NEW ACCOUNT</span>
        <h1>Create account</h1>
        <p>Join Intelligent Student 360 and access your institutional workspace.</p>
      </div>

      {error && (
        <div className="auth-error-banner">
          <AlertCircle size={15} />
          {error}
        </div>
      )}

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <div className="auth-field">
          <label htmlFor="su-name">Full name</label>
          <div className="auth-input-wrap"><UserRound size={17} />
          <input
            id="su-name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="e.g. Dr. Priya Nair"
            required
          />
          </div>
        </div>

        <div className="auth-field">
          <label htmlFor="su-email">Institutional email</label>
          <div className="auth-input-wrap"><Mail size={17} />
          <input
            id="su-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="you@institution.edu"
            required
          />
          </div>
        </div>

        <div className="auth-field">
          <label>Your role</label>
          <RolePicker value={role} onChange={setRole} />
        </div>

        {role === 'Student' && (
          <div className="auth-field">
            <label htmlFor="su-instid">Student / Register number</label>
            <input
              id="su-instid"
              type="text"
              value={institutionId}
              onChange={e => setInstId(e.target.value)}
              placeholder="e.g. 22CS018"
            />
            <span className="auth-field-hint">Required. Your account is linked to this student record.</span>
          </div>
        )}

        <div className="auth-field">
          <label htmlFor="su-pw">Password</label>
          <div className="auth-password-wrap auth-input-wrap"><Lock size={17} />
            <input
              id="su-pw"
              type={showPw ? 'text' : 'password'}
              autoComplete="new-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              required
            />
            <button
              type="button"
              className="auth-password-toggle"
              aria-label={showPw ? 'Hide password' : 'Show password'}
              onClick={() => setShowPw(v => !v)}
            >
              {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          {password && <StrengthBar value={strength} />}
        </div>

        <div className="auth-checkbox-wrap">
          <input
            type="checkbox"
            id="su-agree"
            checked={agreed}
            onChange={e => setAgreed(e.target.checked)}
          />
          <span>
            I agree to the{' '}
            <a href="#terms" onClick={e => e.preventDefault()}>Terms of Use</a>
            {' '}and{' '}
            <a href="#privacy" onClick={e => e.preventDefault()}>Privacy Policy</a>
          </span>
        </div>

        <button type="submit" className="auth-submit" disabled={loading}>
          {loading ? <span className="auth-submit-spinner" /> : null}
          {loading ? 'Creating account…' : 'Create account'}
          {!loading && <ArrowRight size={17} />}
        </button>
      </form>

      <div className="auth-toggle">
        Already have an account?
        <button type="button" onClick={onSwitch}>Sign in</button>
      </div>
    </>
  );
}

// ── Brand header shared ───────────────────────────────────────
function AuthBrand() {
  return (
    <div className="auth-brand">
      <div className="auth-brand-mark">360</div>
      <div>
        <b>Intelligent<span>360</span></b>
        <small>STUDENT 360 PLATFORM</small>
      </div>
    </div>
  );
}

// ── Main AuthPage export ──────────────────────────────────────
/** Set per frontend by .env.<mode> when running one portal per role (npm run dev:roles). */
const PORTAL_ROLE = import.meta.env.VITE_PORTAL_ROLE || '';
if (PORTAL_ROLE && typeof document !== 'undefined') document.title = `${PORTAL_ROLE} · Intelligent Student 360`;

const THEME_KEY = 'is360.theme'; // shared with the workspace, so the choice carries over after sign-in

function initialTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch { /* storage unavailable */ }
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function AuthPage({ onAuthenticated }) {
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'
  const [theme, setTheme] = useState(initialTheme);

  useEffect(() => {
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* storage unavailable */ }
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  return (
    <div className="auth-root" data-theme={theme}>
      <FlowRibbon />
      <header className="auth-top">
        <AuthBrand />
        <button type="button" className="auth-theme-toggle" aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Light mode' : 'Dark mode'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </header>
      <main className="auth-stage">
        <div className="auth-card" key={mode}>
          {mode === 'signin'
            ? <SignInForm onSuccess={onAuthenticated} onSwitch={() => setMode('signup')} />
            : <SignUpForm onSuccess={onAuthenticated} onSwitch={() => setMode('signin')} />}
        </div>
        <AuthHero />
      </main>
      <footer className="auth-foot"><ShieldCheck size={15} />Role-scoped workspace<span>·</span>Accounts and data stored on the department server<span>·</span>Passwords are hashed</footer>
    </div>
  );
}
