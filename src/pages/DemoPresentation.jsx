import { BookOpen, Check, ChevronRight, RotateCcw, X } from 'lucide-react';
import '../styles/presentation.css';
import { clearDemoState } from '../utils/storage';

const walkthrough = [
  ['Department overview', 'HOD', 'Command Centre'],
  ['Class-level assessment concern and evidence', 'HOD', 'Academic Intelligence'],
  ['Compare recommendations and record the HOD decision', 'HOD', 'Academic Intelligence'],
  ['Tutor mentoring follow-up', 'Tutor', 'Class Trajectory & Development'],
  ['Faculty teaching action and evidence', 'Faculty', 'Academic Intelligence'],
  ['Verify the seeded assessment outcome', 'HOD', 'Academic Intelligence'],
  ['Student academic and development journey', 'Student', 'Academic Progress'],
  ['Event and laboratory approvals', 'HOD', 'Club Space Requests'],
  ['Office administration and coordination', 'Office', 'Administration Centre'],
  ['Department development initiatives', 'HOD', 'Roadmaps & Journeys'],
  ['Reports and evidence exports', 'HOD', 'Reports'],
  ['Local AI assistant and its documented limits', 'HOD', 'Command Centre'],
];

export default function DemoPresentation({ role, onClose, onSwitch }) {
  const select = (step) => onSwitch(step[1], step[2]);
  const reset = () => {
    if (!window.confirm('Reset all Student 360 browser-local demo interactions to the original seeded state? Other browser data will not be changed.')) return;
    clearDemoState();
    window.location.reload();
  };
  return <div className="presentation-backdrop" onClick={onClose}><aside className="presentation-panel" onClick={event => event.stopPropagation()}>
    <header><div><small>PRESENTATION MODE · FICTIONAL DEMO DATA</small><h2>Walk through Student 360</h2><p>Choose a step to open the relevant workspace. You can also navigate normally.</p></div><button className="icon-btn" aria-label="Close presentation mode" onClick={onClose}><X size={18}/></button></header>
    <div className="presentation-role"><span>Current demo role</span><b>{role}</b><span>Role changes keep shared browser-local records.</span></div>
    <ol>{walkthrough.map((step, index) => <li key={step[0]}><button onClick={() => select(step)}><i>{index + 1}</i><span><b>{step[0]}</b><small>{step[1]} workspace</small></span><ChevronRight size={15}/></button></li>)}</ol>
    <div className="presentation-actions"><button className="button button-outline" onClick={onClose}><BookOpen size={14}/>Continue manually</button><button className="button button-outline reset-demo" onClick={reset}><RotateCcw size={14}/>Reset demo data</button></div>
    <small className="presentation-foot"><Check size={12}/> Synthetic interactions stay in this browser under the Student 360 demo storage key.</small>
  </aside></div>;
}
