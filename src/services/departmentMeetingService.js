import { actorForRole } from './authorizationService';
import { roleAssignmentService } from './roleAssignmentService';
import { readDemoState, writeDemoState } from '../utils/storage';

const KEY='department.formal-meetings';
const seed=[
 {id:'DM-2026-014',title:'Department weekly review',date:'2026-09-30',startTime:'10:00',durationMinutes:60,location:'HOD Conference Room',participants:['Dr. Priya Nair · HOD','Dr. Meera Nair · Tutor','Prof. Karthik S · Faculty','Department office'],recorderRole:'Tutor',recorderId:'tutor:meera-nair',minutes:'Review pending academic requests, course delivery updates, and upcoming club interviews.',decisions:['Confirm interview panel for both student clubs.','Review open attendance correction requests.'],status:'Submitted for HOD review'},
 {id:'DM-2026-015',title:'Tutor and mentor coordination',date:'2026-09-30',startTime:'15:00',durationMinutes:45,location:'Seminar Room 2',participants:['Dr. Meera Nair · Tutor','Prof. Karthik S · Faculty','Dr. Priya Nair · HOD'],recorderRole:'Tutor',recorderId:'tutor:meera-nair',minutes:'Coordinate follow-up cadence for mentees and review meeting actions.',decisions:['Record follow-up actions in the mentoring workspace.'],status:'Minutes recorded'},
 {id:'DM-2026-016',title:'Club secretary selection panel',date:'2026-10-01',startTime:'11:00',durationMinutes:50,location:'Innovation Hall',participants:['Dr. Priya Nair · HOD','Dr. Meera Nair · Tutor','Prof. Karthik S · Faculty','GitHub Campus Club candidates','Your Right Club candidates'],recorderRole:'Faculty',recorderId:'faculty:karthik-s',minutes:'',decisions:[],status:'Draft'},
];
function all(){
 const rows=readDemoState(KEY,seed);
 const migrated=rows.map(item=>{
  const recorderWasHod=item.recorderRole==='HOD'||item.recorderId==='hod:priya-nair';
  const status=item.status==='Minutes recorded'||item.status==='Minutes pending'?(item.status==='Minutes pending'?'Draft':'Submitted for HOD review'):item.status;
  return recorderWasHod
   ? {...item,recorderRole:'Tutor',recorderId:'tutor:meera-nair',status}
   : {...item,status};
 });
 if(JSON.stringify(rows)!==JSON.stringify(migrated)) writeDemoState(KEY,migrated);
 return migrated;
}
export const departmentMeetingService={
 list(role,actorId){if(!['HOD','Tutor','Faculty'].includes(role))return[];const actor=actorForRole(role,actorId);return all().filter(x=>role==='HOD'||(x.recorderRole===role&&x.recorderId===actor.actorId)).map(x=>({...x,participants:[...x.participants],decisions:[...x.decisions],canRecord:role!=='HOD'&&['Draft','Returned for correction'].includes(x.status)&&x.recorderId===actor.actorId&&((role==='Tutor')||(role==='Faculty'&&roleAssignmentService.canRecordFormalMinutes(role,actorId))),canReview:role==='HOD'&&x.status==='Submitted for HOD review'}));},
 recordMinutes(id,input,role,actorId){if(!['Tutor','Faculty'].includes(role))throw new Error('Only the designated meeting recorder can enter formal minutes.');const actor=actorForRole(role,actorId);const rows=all();const meeting=rows.find(x=>x.id===id);if(!meeting)throw new Error('Meeting record was not found.');const authorized=meeting.recorderId===actor.actorId&&['Draft','Returned for correction'].includes(meeting.status)&&((role==='Tutor')||(role==='Faculty'&&roleAssignmentService.canRecordFormalMinutes(role,actorId)));if(!authorized)throw new Error('Only the concerned designated recorder can edit draft or returned minutes.');if(!input.minutes?.trim()||!Array.isArray(input.participants)||input.participants.length===0)throw new Error('Minutes and attendee list are required.');const duration=Number(input.durationMinutes);if(!Number.isFinite(duration)||duration<5||duration>480)throw new Error('Meeting duration must be between 5 minutes and 8 hours.');const updated={...meeting,durationMinutes:duration,participants:input.participants,minutes:input.minutes.trim(),decisions:(input.decisions||[]).filter(Boolean),recordedBy:actor.actorId,recordedAt:new Date().toISOString(),status:'Submitted for HOD review'};writeDemoState(KEY,rows.map(x=>x.id===id?updated:x));return {...updated};},
 reviewMinutes(id,decision,reason,role,actorId){if(role!=='HOD')throw new Error('Only the HOD can review submitted minutes.');if(!['approve','return'].includes(decision))throw new Error('Choose approve or return for correction.');if(decision==='return'&&!reason?.trim())throw new Error('Add a correction reason.');const rows=all();const meeting=rows.find(x=>x.id===id);if(!meeting)throw new Error('Meeting record was not found.');if(meeting.status!=='Submitted for HOD review')throw new Error('Only submitted minutes can be reviewed.');const updated={...meeting,status:decision==='approve'?'Approved':'Returned for correction',reviewedBy:actorForRole(role,actorId).actorId,reviewedAt:new Date().toISOString(),reviewReason:reason?.trim()||'',reviewHistory:[...(meeting.reviewHistory||[]),{decision,reason:reason?.trim()||'',reviewedAt:new Date().toISOString()}]};writeDemoState(KEY,rows.map(x=>x.id===id?updated:x));return {...updated};},
};
