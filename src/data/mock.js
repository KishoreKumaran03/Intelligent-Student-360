import { dataStore } from '../services/dataStore';

const IS_TEST = typeof describe !== 'undefined' || typeof it !== 'undefined' || (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test');

// Test fixtures used during unit testing
const testStudents = [
    { id: '22CS041', name: 'Aarav Menon', initials: 'AM', program: 'B.Tech Computer Science', section: 'CSE · A', semester: 7, mentor: 'Dr. Meera Nair', cgpa: 8.2, attendance: 72, cia: 61, credits: 118, arrears: 0, readiness: 68, status: 'Needs attention', trend: '−19%', skills: ['Python', 'SQL', 'React', 'Communication'], gaps: ['DSA', 'Cloud'] },
    { id: '22CS018', name: 'Ananya Rao', initials: 'AR', program: 'B.Tech Computer Science', section: 'CSE · A', semester: 7, mentor: 'Dr. Meera Nair', cgpa: 9.1, attendance: 94, cia: 86, credits: 124, arrears: 0, readiness: 91, status: 'On track', trend: '+4%', skills: ['Python', 'ML', 'SQL', 'Statistics'], gaps: ['Cloud', 'Deployment'] },
    { id: '22CS067', name: 'Ishaan Kumar', initials: 'IK', program: 'B.Tech Computer Science', section: 'CSE · B', semester: 7, mentor: 'Prof. Karthik S', cgpa: 6.8, attendance: 68, cia: 54, credits: 104, arrears: 2, readiness: 42, status: 'High priority', trend: '−24%', skills: ['Java', 'SQL'], gaps: ['DSA', 'Cloud', 'Communication'] },
    { id: '22CS032', name: 'Diya Joseph', initials: 'DJ', program: 'B.Tech Computer Science', section: 'CSE · A', semester: 7, mentor: 'Dr. Meera Nair', cgpa: 8.7, attendance: 89, cia: 81, credits: 120, arrears: 0, readiness: 82, status: 'On track', trend: '+8%', skills: ['Java', 'React', 'Leadership'], gaps: ['Cloud'] },
    { id: '22CS055', name: 'Rohan Das', initials: 'RD', program: 'B.Tech Computer Science', section: 'CSE · B', semester: 7, mentor: 'Prof. Karthik S', cgpa: 7.4, attendance: 79, cia: 65, credits: 112, arrears: 1, readiness: 63, status: 'In progress', trend: '−6%', skills: ['Python', 'Java', 'SQL'], gaps: ['DSA', 'Communication'] },
    { id: '22CS009', name: 'Nila Krishnan', initials: 'NK', program: 'B.Tech Computer Science', section: 'CSE · A', semester: 7, mentor: 'Dr. Meera Nair', cgpa: 9.4, attendance: 97, cia: 92, credits: 128, arrears: 0, readiness: 96, status: 'On track', trend: '+11%', skills: ['Python', 'ML', 'SQL', 'Cloud'], gaps: ['Deployment'] }
];

const demoNames = ['Sanjay Kumar','Aishwarya Menon','Vikram Iyer','Kavya Raman','Arjun Nair','Meera Krishnan','Dev Patel','Sahana Reddy','Nikhil Das','Priya Varma','Aditya Shah','Anjali Thomas','Rahul Bose','Tanvi Kapoor','Karthik Raj','Ira Srinivasan','Manoj Pillai','Riya Sen','Akhil Mohan','Sneha Babu','Varun Ramesh','Pooja Nair','Harish Kumar','Maya Joseph'];
demoNames.forEach((name,index)=>{
    const year=index<12?'23':'24';
    const number=String(101+index).padStart(3,'0');
    const section=index%2?'CSE · B':'CSE · A';
    const mentor=index%3===0?'Prof. Karthik S':'Dr. Meera Nair';
    const cgpa=Number((6.6+(index*7%28)/10).toFixed(1));
    const attendance=64+(index*13%35);
    const cia=54+(index*11%43);
    testStudents.push({id:`${year}CS${number}`,name,initials:name.split(' ').map(x=>x[0]).join('').slice(0,2),program:'B.Tech Computer Science',section,semester:year==='23'?5:3,mentor,cgpa,attendance,cia,credits:year==='23'?82+(index*3%18):40+(index*2%14),arrears:index%7===0?1:0,readiness:48+(index*9%48),status:attendance<75||cia<60?'Needs attention':'On track',trend:index%2?'+3%':'−2%',skills:index%3===0?['Java','SQL','React']:['Python','SQL','Statistics'],gaps:index%3===0?['Cloud','Communication']:['DSA','Deployment']});
});

const additionalDemoNames = ['Naveen Iyer','Tara Balaji','Rishi Menon','Sana Qureshi','Devika Nair','Joel Mathew','Mira Shah','Kabir Das','Leela Krishnan','Ayaan Thomas','Ishita Sen','Neil Varma','Anvi Pillai','Adarsh Bose','Rhea Kapoor','Kiran Joseph','Sahil Reddy','Nandita Rao','Farhan Ali','Megha Suresh','Arnav Gupta','Pavithra Mohan','Zoya Khan','Vivek Raj','Aditi Paul','Manav Dutta'];
additionalDemoNames.forEach((name,index)=>{
    const cgpa=Number((6.7+(index*11%31)/10).toFixed(1));
    const attendance=62+(index*17%38);
    const cia=51+(index*13%47);
    const year=index<13?'23':'24';
    testStudents.push({id:`25CS${String(201+index).padStart(3,'0')}`,name,initials:name.split(' ').map(x=>x[0]).join('').slice(0,2),program:'B.Tech Computer Science',section:'CSE · B',semester:7,mentor:index%4===0?'Prof. Karthik S':'Dr. Meera Nair',cgpa,attendance,cia,credits:112+(index*3%25),arrears:index%8===0?1:index%13===0?2:0,readiness:45+(index*9%51),status:attendance<75||cia<60?'Needs attention':'On track',trend:index%3===0?'−5%':'+4%',skills:index%4===0?['Java','SQL','Cloud']:index%4===1?['Python','React','Communication']:['Python','SQL','Statistics'],gaps:index%4===0?['DSA','Cloud']:index%4===1?['Deployment']:['Normalization','Communication'],projects:[{id:`PRJ-25B-${201+index}`,title:index%3===0?'Campus Resource Tracker':index%3===1?'Course Analytics Toolkit':'Accessible Study Planner',status:index%3===0?'Completed':'In progress'}],certifications:index%5===0?['SQL Foundations']:[],achievements:index%7===0?['Department project showcase']:[]});
});

const testFaculty = [
    {id:'faculty:karthik-s',name:'Prof. Karthik S',department:'Computer Science',courses:['CS302 · Database Systems','CS304 · Computer Networks'],responsibilities:['Faculty Development Coordinator']},
    {id:'faculty:meera-nair',name:'Dr. Meera Nair',department:'Computer Science',courses:['CS401 · Software Engineering','Tutor · CSE-A'],responsibilities:['Tutor Coordinator']},
    {id:'faculty:arun-p',name:'Dr. Arun Prakash',department:'Computer Science',courses:['CS403 · Machine Learning'],responsibilities:['AI Lab Coordinator']},
    {id:'faculty:lakshmi-r',name:'Dr. Lakshmi Raman',department:'Computer Science',courses:['CS402 · Cloud Computing'],responsibilities:['Cloud Lab Coordinator']},
    {id:'faculty:devika-s',name:'Prof. Devika Shah',department:'Computer Science',courses:['CS405 · Professional Communication'],responsibilities:[]},
    {id:'faculty:rahul-m',name:'Dr. Rahul Menon',department:'Computer Science',courses:['CS406 · Cybersecurity'],responsibilities:[]},
    {id:'faculty:asha-v',name:'Dr. Asha Varghese',department:'Computer Science',courses:['CS407 · Data Analytics'],responsibilities:[]},
    {id:'faculty:vinod-k',name:'Prof. Vinod Kumar',department:'Computer Science',courses:['CS408 · Distributed Systems'],responsibilities:[]},
];

const testCases = [
    { id: 'CASE-2408', student: 'Aarav Menon', studentId: '22CS041', type: 'Attendance & academic', priority: 'High', owner: 'Dr. Meera Nair', status: 'In progress', due: 'Today', evidence: 'Attendance 72% (−19 pts); CIA average 61% (−17 pts); 2 missed assessments.' },
    { id: 'CASE-2402', student: 'Ishaan Kumar', studentId: '22CS067', type: 'Academic support', priority: 'Urgent', owner: 'Prof. Karthik S', status: 'Awaiting student', due: '27 Sep', evidence: '2 active arrears; attendance 68%; CIA average 54%.' },
    { id: 'CASE-2396', student: 'Rohan Das', studentId: '22CS055', type: 'Placement readiness', priority: 'Medium', owner: 'Dr. Meera Nair', status: 'Assigned', due: '30 Sep', evidence: 'DSA competency at 55%; resume review not completed.' }
];

const testMeetings = [
    { id: 'MTG-001', date: 'Today · 2:30 PM', title: 'Aarav Menon · mentoring check-in', studentId: '22CS041', studentName: 'Aarav Menon', meta: 'CASE-2408 · Seminar room 2', owner: 'Dr. Meera Nair', status: 'Scheduled' },
    { id: 'MTG-002', date: 'Tomorrow · 11:00 AM', title: 'CSE-A tutor review', meta: '6 students · Faculty lounge', owner: 'Dr. Meera Nair', status: 'Scheduled' },
    { id: 'MTG-003', date: 'Mon, 29 Sep · 3:00 PM', title: 'Placement readiness review', meta: 'Placement cell · Online', owner: 'Prof. Karthik S', status: 'Scheduled' }
];

const testRequests = [
    { id: 'REQ-091', who: 'Diya Joseph', studentId: '22CS032', type: 'External event · OD', date: '25 Sep', status: 'Pending', reason: 'National Women in Tech Summit · 26 Sep' },
    { id: 'REQ-088', who: 'Aarav Menon', studentId: '22CS041', type: 'Mentor appointment', date: '24 Sep', status: 'Under review', reason: 'Discuss academic recovery roadmap' },
    { id: 'REQ-082', who: 'Ishaan Kumar', studentId: '22CS067', type: 'Attendance correction', date: '23 Sep', status: 'Needs information', reason: 'CS302 · supporting document requested' },
    { id: 'REQ-117', who: 'Sanjay Kumar', studentId: '23CS101', type: 'Attendance correction', date: '29 Sep', status: 'Under review', reason: 'CS402 attendance entry for 24 Sep' },
    { id: 'REQ-116', who: 'Aishwarya Menon', studentId: '23CS102', type: 'Academic request', date: '29 Sep', status: 'Pending', reason: 'Course registration adjustment' },
    { id: 'REQ-115', who: 'Vikram Iyer', studentId: '23CS103', type: 'Project registration', date: '28 Sep', status: 'Under review', reason: 'Register capstone project team' },
    { id: 'REQ-114', who: 'Kavya Raman', studentId: '23CS104', type: 'External event OD', date: '28 Sep', status: 'Pending', reason: 'Inter-college hackathon participation' },
    { id: 'REQ-113', who: 'Arjun Nair', studentId: '23CS105', type: 'Mentor appointment', date: '27 Sep', status: 'Needs information', reason: 'Add meeting availability' },
    { id: 'REQ-112', who: 'Meera Krishnan', studentId: '23CS106', type: 'Leave request', date: '27 Sep', status: 'Pending', reason: 'Medical leave · supporting document pending' },
    { id: 'REQ-111', who: 'Dev Patel', studentId: '23CS107', type: 'Grievance', date: '26 Sep', status: 'Under review', reason: 'Request confidential academic support' },
    { id: 'REQ-110', who: 'Sahana Reddy', studentId: '23CS108', type: 'Competition participation', date: '26 Sep', status: 'Pending', reason: 'Register for state coding challenge' },
    { id: 'REQ-109', who: 'Nikhil Das', studentId: '23CS109', type: 'Internship declaration', date: '25 Sep', status: 'Under review', reason: 'Submit internship undertaking' },
    { id: 'REQ-108', who: 'Priya Varma', studentId: '23CS110', type: 'Event permission OD', date: '25 Sep', status: 'Pending', reason: 'Student developer conference' }
];

const testOpportunities = [
    { name: 'National CodeSprint Hackathon', company: 'TechForge Community', deadline: '04 Nov', skills: ['Python', 'DSA', 'SQL'], eligible: 18 },
    { name: 'Applied AI Innovation Challenge', company: 'AI Society India', deadline: '10 Nov', skills: ['Python', 'ML', 'Statistics'], eligible: 12 },
    { name: 'Cyber Defense Capture the Flag', company: 'SecureCampus Labs', deadline: '12 Nov', skills: ['Linux', 'Networking', 'Cybersecurity'], eligible: 9 },
    { name: 'Smart Campus Buildathon', company: 'Campus Innovation Cell', deadline: '18 Nov', skills: ['React', 'API integration', 'SQL'], eligible: 15 }
];

// Full synthetic demonstration cohort. Loaded on request from the workspace
// ("Load demo cohort"); never loaded automatically.
export const demoDataset = {
    students: testStudents,
    faculty: testFaculty,
    cases: testCases,
    meetings: testMeetings,
    requests: testRequests,
    opportunities: testOpportunities.map((item, index) => ({ id: `OPP-${101 + index}`, ...item }))
};

// In test environment, populate with test fixtures.
// In live browser environment, initialize from dataStore (starts empty: 0 demo records).
export const students = IS_TEST ? [...testStudents] : [...dataStore.getStudents()];
export const facultyDirectory = IS_TEST ? [...testFaculty] : [...dataStore.getFaculty()];
export const cases = IS_TEST ? [...testCases] : [...dataStore.getCases()];
export const meetings = IS_TEST ? [...testMeetings] : [...dataStore.getMeetings()];
export const requests = IS_TEST ? [...testRequests] : [...dataStore.getRequests()];
export const opportunities = IS_TEST ? [...testOpportunities] : [...dataStore.getOpportunities()];
export const evidenceRows = [
    { source: 'Attendance register', value: 'Live register synced', time: 'Updated today', fresh: 'Current' },
    { source: 'Continuous assessment ledger', value: 'Course marks recorded', time: 'Updated today', fresh: 'Current' },
    { source: 'Mentoring review', value: 'Follow-up timeline active', time: 'Institutional records', fresh: 'Current' }
];

// Helper to keep arrays in sync with dataStore in browser mode
if (!IS_TEST && typeof window !== 'undefined') {
    const syncCollections = () => {
        const liveStudents = dataStore.getStudents();
        students.length = 0;
        students.push(...liveStudents);

        const liveFaculty = dataStore.getFaculty();
        facultyDirectory.length = 0;
        facultyDirectory.push(...liveFaculty);

        const liveCases = dataStore.getCases();
        cases.length = 0;
        cases.push(...liveCases);

        const liveMeetings = dataStore.getMeetings();
        meetings.length = 0;
        meetings.push(...liveMeetings);

        const liveRequests = dataStore.getRequests();
        requests.length = 0;
        requests.push(...liveRequests);

        const liveOpportunities = dataStore.getOpportunities();
        opportunities.length = 0;
        opportunities.push(...liveOpportunities);
    };

    dataStore.subscribe(syncCollections);
    window.addEventListener('student360:data-change', syncCollections);
}

export const navGroups = [
    { label: 'OVERVIEW', items: ['Command Centre'] },
    { label: 'PEOPLE', items: ['Students', 'Faculty', 'Mentoring'] },
    { label: 'ACADEMICS', items: ['Academic Intelligence', 'Competencies'] },
    { label: 'DEVELOPMENT', items: ['Roadmaps & Journeys', 'Placement'] },
    { label: 'OPERATIONS', items: ['Cases', 'Meetings', 'Requests & Approvals', 'Events & Activities', 'Resources'] },
    { label: 'INSIGHTS', items: ['Reports', 'Data Import & Quality', 'External Intelligence', 'Feedback', 'Alumni'] }
];

export const roleViews = {
    HOD: ['Command Centre', 'Students', 'Faculty', 'Academic Intelligence', 'Roadmaps & Journeys', 'Placement', 'Cases', 'Meetings', 'Requests & Approvals', 'Events & Activities', 'Reports', 'Data Import & Quality', 'External Intelligence', 'Alumni'],
    Tutor: ['Command Centre', 'Students', 'Class Academic Progress', 'Class Trajectory & Development', 'Placement', 'Cases', 'Meetings', 'Requests & Approvals', 'Events & Activities'],
    Student: ['Command Centre', 'Academic Progress', 'Roadmaps & Journeys', 'Meetings', 'Requests & Approvals', 'Events & Competitions', 'Messages'],
    Faculty: ['Command Centre', 'Students', 'Class Academic Progress', 'Academic Intelligence', 'Cases', 'Meetings', 'Requests & Approvals', 'Events & Activities', 'My Assigned Work'],
    Office: ['Command Centre', 'Administration Centre', 'Requests & Approvals', 'Events & Activities', 'Resources', 'Reports', 'Data Import & Quality']
};
