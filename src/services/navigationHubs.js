/**
 * Sidebar grouping. Each hub collects related pages under one sidebar entry; the pages inside a
 * hub appear as tabs at the top of the page. Which pages a role sees still comes from
 * navigationForRole() (the role's permissions), so hubs never expose a page a role cannot open.
 */
import { BarChart3, BookOpen, BriefcaseBusiness, CalendarDays, ClipboardCheck, LayoutDashboard, MessagesSquare, NotebookPen, UserRound, Users } from 'lucide-react';

const HUBS = [
  { id: 'home', label: 'Dashboard', icon: LayoutDashboard, pages: ['Command Centre', "Today's Schedule", 'Administration Centre'] },
  { id: 'people', label: { HOD: 'People', Tutor: 'Mentees', Faculty: 'My Students' }, icon: Users, pages: ['Students', 'Faculty', 'Mentoring'] },
  { id: 'academics', label: { Student: 'My Learning' }, fallback: 'Academics', icon: BookOpen, pages: ['Academic Progress', 'Class Academic Progress', 'Academic Intelligence', 'My Assigned Work', 'Class Trajectory & Development', 'Roadmaps & Journeys', 'Achievements & Research', 'My Projects', 'My Activities'] },
  { id: 'approvals', label: { HOD: 'Approvals', Tutor: 'Reviews', Student: 'My Requests', Faculty: 'Requests & Roles', Office: 'Requests & Labs' }, fallback: 'Requests', icon: ClipboardCheck, pages: ['Requests & Approvals', 'Club & Faculty Roles', 'Club Space Requests', 'Cases', 'Resources', 'My Responsibilities'] },
  { id: 'meetings', label: 'Meetings', icon: CalendarDays, pages: ['Meetings'] },
  // Formal department minutes get their own entry, so recorders and the HOD find them straight away.
  { id: 'minutes', label: 'Meeting Minutes', icon: NotebookPen, pages: ['Formal Meetings'] },
  { id: 'opportunities', label: 'Opportunities & Events', icon: BriefcaseBusiness, pages: ['Placement', 'Shared With Me', 'Events & Activities', 'Events & Competitions', 'Alumni'] },
  { id: 'insights', fallback: 'Reports & Data', icon: BarChart3, pages: ['Reports', 'External Intelligence', 'Data Import & Quality'] },
  { id: 'messages', label: 'Messages', icon: MessagesSquare, pages: ['Messages'] },
  { id: 'account', label: 'My Account', icon: UserRound, pages: ['My Profile', 'My Settings'] },
];

/** Extra pages a role may open that were not in its sidebar. */
const EXTRA_PAGES = {
  HOD: [{ page: 'Club & Faculty Roles', label: 'Club & Faculty Roles' }],
};

const labelFor = (hub, role) => (typeof hub.label === 'string' ? hub.label : hub.label?.[role] || hub.fallback || hub.id);

/**
 * Group a role's sidebar items into hubs.
 * @param groups output of navigationForRole(role)
 * @param canOpen (page) => boolean, used for EXTRA_PAGES
 */
export function buildHubs(groups, role, canOpen = () => true) {
  const items = groups.flatMap(group => group.items);
  for (const extra of EXTRA_PAGES[role] || []) if (!items.some(item => item.page === extra.page) && canOpen(extra.page)) items.push(extra);
  const used = new Set();
  const hubs = [];
  for (const hub of HUBS) {
    const members = hub.pages.map(page => items.find(item => item.page === page)).filter(Boolean);
    if (!members.length) continue;
    members.forEach(item => used.add(item.page));
    hubs.push({ id: hub.id, label: members.length === 1 ? members[0].label : labelFor(hub, role), icon: hub.icon, items: members });
  }
  // Anything not covered by a hub keeps its own entry, so no page is ever lost from the menu.
  for (const item of items) if (!used.has(item.page)) hubs.push({ id: `page:${item.page}`, label: item.label, icon: null, items: [item] });
  return hubs;
}

export function hubForPage(hubs, page) {
  return hubs.find(hub => hub.items.some(item => item.page === page)) || null;
}
