import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import AuthPage from './pages/AuthPage';
import AssistantWidget from './assistant/AssistantWidget';
import { authService } from './services/authService';
import { dataStore } from './services/dataStore';
import { setActiveIdentity } from './services/authorizationService';
import { startSync, stopSync } from './utils/storage';
import './styles/styles.css';
import './styles/dashboard.css';
import './styles/transfer.css';
import './styles/layout-fixes.css';
import '@fontsource-variable/inter';
import './styles/theme.css';
import './styles/shell.css';

/**
 * Before the workspace opens: confirm the session with the server, load the shared records and
 * workspace state from MongoDB, and link a student account to its own record.
 */
async function prepareWorkspace(stored) {
  const session = await authService.validate(stored);
  if (!session) return null;
  if (!session.offline) {
    await dataStore.syncFromBackend();
    const shared = await startSync();
    if (!shared) session.offline = true;
  }
  setActiveIdentity(session);
  return session;
}

function Loading() {
  return _jsxs("div", { className: "boot-screen", role: "status", "aria-live": "polite", children: [_jsx("div", { className: "boot-mark", children: "360" }), _jsx("b", { children: "Opening your workspace" }), _jsx("small", { children: "Loading shared department records…" })] });
}

function Root() {
  const [stored, setStored] = useState(() => authService.getSession());
  const [session, setSession] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setSession(null);
    if (!stored) { stopSync(); return undefined; }
    prepareWorkspace(stored).then(ready => {
      if (cancelled) return;
      if (ready) setSession(ready); else setStored(null);
    });
    return () => { cancelled = true; };
  }, [stored]);

  const handleSignOut = () => {
    stopSync();
    authService.signOut();
    setStored(null);
  };

  if (!stored) return _jsx(AuthPage, { onAuthenticated: setStored });
  if (!session) return _jsx(Loading, {});

  return _jsxs(React.Fragment, {
    children: [
      _jsx(App, { session, onSignOut: handleSignOut }),
      _jsx(AssistantWidget, {}),
    ]
  });
}

createRoot(document.getElementById('root')).render(
  _jsx(React.StrictMode, { children: _jsx(Root, {}) })
);
