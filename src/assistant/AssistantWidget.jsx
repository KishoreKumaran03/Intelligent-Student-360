import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bot, Copy, ListChecks, MessageCircle, Plus, Send, X } from 'lucide-react';
import { FAQ, answerFor, linkFor, matchQuestion, startersFor } from './faq';
import { appRouteHash } from '../services/navigationService';
import { authorizationService } from '../services/authorizationService';
import '../styles/assistant.css';

/** The signed-in role (the widget sits outside the app, so it reads the saved session). */
function currentRole() {
  try { return JSON.parse(localStorage.getItem('is360.session') || 'null')?.role || import.meta.env.VITE_PORTAL_ROLE || ''; } catch { return ''; }
}

/**
 * Demo assistant. No AI model: each question is matched to one of 20 written answers
 * (src/assistant/faq.js), with an answer for the asker's role and a button to the page it mentions.
 */
export default function AssistantWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const [browse, setBrowse] = useState(false);
  const [role, setRole] = useState(currentRole);
  const scrollRef = useRef(null);
  const timer = useRef(null);

  useEffect(() => { if (open) setRole(currentRole()); }, [open]);
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' }); }, [messages, typing, open, browse]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const canOpen = link => Boolean(link && role && authorizationService.canOpenPage(role, link.page));
  const goTo = link => { window.location.hash = appRouteHash(link.page); };

  function reply(question, entry) {
    if (entry) {
      const match = matchQuestion(question);
      const related = (match.entry?.id === entry.id ? match.alternatives : []).filter(item => item.id !== entry.id).slice(0, 2);
      return { role: 'assistant', content: answerFor(entry, role), matched: entry.question, link: linkFor(entry, role), related };
    }
    const match = matchQuestion(question);
    if (match.entry) return reply(question, match.entry);
    return {
      role: 'assistant', unknown: true,
      content: 'I don\'t have an answer for that yet. I can help with requests and approvals, lab and event bookings, club roles, meeting minutes, attendance and course health, placement readiness, reports and downloads, and data import.',
      related: (match.alternatives.length ? match.alternatives : startersFor(role)).slice(0, 3),
    };
  }

  function ask(text, entry) {
    const question = String(text || '').trim();
    if (!question || typing) return;
    setBrowse(false);
    setMessages(list => [...list, { role: 'user', content: question }]);
    setDraft('');
    setTyping(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { setMessages(list => [...list, reply(question, entry)]); setTyping(false); }, 350);
  }

  return <>
    <button className="assistant-launch" aria-label={open ? 'Close assistant' : 'Open assistant'} onClick={() => setOpen(!open)}>
      {open ? <X size={21} /> : <MessageCircle size={22} />}
      <span>{open ? 'Close' : 'Ask AI'}</span>
    </button>

    {open && <section className="assistant-panel" aria-label="Student 360 assistant">
      <header className="assistant-head">
        <div className="assistant-bot"><Bot size={19} /></div>
        <div>
          <b>Student 360 Assistant</b>
          <small>Answers {FAQ.length} common questions{role ? ` · for ${role}` : ''}</small>
        </div>
        <button aria-label="All questions" title="All questions" onClick={() => setBrowse(!browse)}><ListChecks size={18} /></button>
        <button aria-label="New conversation" title="New conversation" onClick={() => { window.clearTimeout(timer.current); setTyping(false); setMessages([]); setBrowse(false); }}><Plus size={18} /></button>
        <button aria-label="Close assistant" onClick={() => setOpen(false)}><X size={18} /></button>
      </header>

      <div className="assistant-messages" ref={scrollRef} aria-live="polite">
        {browse ? <div className="assistant-browse">
          <h3>All {FAQ.length} questions</h3>
          {FAQ.map(entry => <button key={entry.id} onClick={() => ask(entry.question, entry)}>{entry.question}</button>)}
        </div> : <>
          {!messages.length && <div className="assistant-welcome">
            <div className="assistant-bot large"><Bot size={24} /></div>
            <h3>How can I help?</h3>
            <p>Ask in your own words, or pick a question.</p>
            <div className="assistant-suggestions">
              {startersFor(role).map(entry => <button key={entry.id} onClick={() => ask(entry.question, entry)}>{entry.question}</button>)}
              <button className="assistant-more" onClick={() => setBrowse(true)}><ListChecks size={14} /> See all {FAQ.length} questions</button>
            </div>
          </div>}

          {messages.map((m, i) => <article className={`assistant-message ${m.role}`} key={i}>
            {m.matched && <small className="assistant-matched">{m.matched}</small>}
            <div>{m.content}</div>
            {canOpen(m.link) && <button className="assistant-go" onClick={() => goTo(m.link)}>{m.link.label} <ArrowRight size={13} /></button>}
            {m.related?.length > 0 && <div className="assistant-related">
              <small>{m.unknown ? 'Try one of these:' : 'You might also ask:'}</small>
              {m.related.map(entry => <button key={entry.id} onClick={() => ask(entry.question, entry)}>{entry.question}</button>)}
            </div>}
            {m.role === 'assistant' && <button className="assistant-copy" aria-label="Copy answer" title="Copy answer" onClick={() => navigator.clipboard?.writeText(m.content)}><Copy size={13} /></button>}
          </article>)}

          {typing && <div className="assistant-loading"><i /><i /><i /> Typing…</div>}
        </>}
      </div>

      <form className="assistant-compose" onSubmit={e => { e.preventDefault(); ask(draft); }}>
        <textarea value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(draft); } }} maxLength={500} placeholder="Ask about requests, bookings, minutes, reports…" aria-label="Message" />
        <button type="submit" disabled={!draft.trim() || typing} aria-label="Send message"><Send size={17} /></button>
      </form>
      <footer className="assistant-foot">Intelligent Student 360 · demo help assistant</footer>
    </section>}
  </>;
}
