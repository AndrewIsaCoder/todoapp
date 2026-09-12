export type Priority = 'High' | 'Medium' | 'Low'
export type Role = 'owner' | 'editor' | 'viewer'
export type ProjectColor = 'slate' | 'rose' | 'amber' | 'emerald' | 'sky' | 'violet'

export type Theme = 'system' | 'light' | 'dark'
export type Accent = 'ink' | 'sky' | 'violet' | 'emerald' | 'amber' | 'rose'

/** Preferințele salvate în cont, aceleași câmpuri ca pe server. */
export interface Preferences {
  theme: Theme
  accent: Accent
  density: 'comfortable' | 'compact'
  weekStart: 'monday' | 'sunday'
  landing: 'dashboard' | 'today' | 'projects'
  defaultPriority: Priority

  focusMinutes: number
  shortBreakMinutes: number
  longBreakMinutes: number
  roundsBeforeLongBreak: number
  autoStartBreaks: boolean
  autoStartFocus: boolean
  soundEnabled: boolean
  desktopNotifications: boolean

  dailyGoal: number
  weeklyFocusGoal: number
}

export interface User {
  id: string
  email: string
  name: string
  avatarHue: number
  isAdmin: boolean
  roleTitle: string
  bio: string
  timezone: string
  preferences: Preferences
  onboardedAt: string | null
  createdAt: string
}

/** Sesiune activă (un dispozitiv conectat). */
export interface SessionInfo {
  id: string
  device: string
  userAgent: string
  createdAt: string
  expiresAt: string
  current: boolean
}

export interface Member extends Pick<User, 'id' | 'email' | 'name' | 'avatarHue'> {
  role: Role
  joinedAt: string
}

export interface Project {
  id: string
  name: string
  color: ProjectColor
  ownerId: string
  position: number
  archived: boolean
  createdAt: string
  updatedAt: string
  role: Role
  taskCount: number
  openTaskCount: number
  memberCount: number
}

export interface Label {
  id: string
  name: string
  color: ProjectColor
}

export interface Task {
  id: string
  projectId: string
  title: string
  notes: string
  priority: Priority
  completed: boolean
  dueDate: string | null
  position: number
  createdBy: string
  completedAt: string | null
  createdAt: string
  updatedAt: string
  assignee: Pick<User, 'id' | 'name' | 'avatarHue'> | null
  labels: Label[]
  commentCount: number

  /** Timp: estimare, total cronometrat și momentul pornirii, dacă rulează acum. */
  estimateMinutes: number | null
  trackedSeconds: number
  timerStartedAt: string | null
  timerUserId: string | null
  subtaskCount: number
  subtaskDone: number
  subtasks?: Subtask[]

  /** Completate doar de rutele personale, care traversează proiectele. */
  projectName?: string
  projectColor?: ProjectColor
}

export interface Subtask {
  id: string
  taskId: string
  title: string
  done: boolean
  position: number
  createdAt: string
}

/** O sesiune de lucru înregistrată: pomodoro, cronometru sau timp adăugat manual. */
export interface TimeEntry {
  id: string
  taskId: string | null
  taskTitle: string | null
  projectId: string | null
  projectName: string | null
  projectColor: ProjectColor | null
  mode: 'focus' | 'break' | 'manual'
  seconds: number
  note: string
  startedAt: string
  endedAt: string
}

/** O zi din seriile pentru grafice. */
export interface DayStat {
  date: string
  completed: number
  focusSeconds: number
  sessions: number
}

export interface Agenda {
  day: string
  overdue: Task[]
  today: Task[]
  tomorrow: Task[]
  week: Task[]
  later: Task[]
  unscheduled: Task[]
  completedToday: Task[]
}

export interface Overview {
  day: string
  counts: {
    open: number
    assigned: number
    projects: number
    dueToday: number
    overdue: number
    completedToday: number
  }
  priorities: Record<Priority, number>
  focus: { todaySeconds: number; weekSeconds: number; sessionsToday: number }
  streak: number
  series: DayStat[]
  projects: { id: string; name: string; color: ProjectColor; total: number; open: number; focusSeconds: number }[]
  agenda: {
    overdue: Task[]
    today: Task[]
    tomorrow: Task[]
    unscheduled: Task[]
    completedToday: Task[]
  }
}

export interface Comment {
  id: string
  body: string
  createdAt: string
  author: Pick<User, 'id' | 'name' | 'avatarHue'>
}

export interface ActivityEntry {
  id: string
  projectId: string
  taskId: string | null
  type: string
  payload: Record<string, unknown> & { title?: string; name?: string; role?: string }
  createdAt: string
  actor: Pick<User, 'id' | 'name' | 'avatarHue'>
}

export interface AuthResponse {
  user: User
  accessToken: string
  refreshToken: string
  expiresIn: number
}

/** Eveniment primit prin WebSocket. */
export interface RealtimeEvent<T = Record<string, unknown>> {
  type: string
  projectId?: string
  payload: T
  at?: string
}

/* ---------------------------------------------------------------
   Panoul de administrare
--------------------------------------------------------------- */
type Person = Pick<User, 'id' | 'name' | 'avatarHue'> & { email?: string }

export interface AdminUser extends Pick<User, 'id' | 'name' | 'email' | 'avatarHue' | 'roleTitle' | 'createdAt' | 'onboardedAt' | 'isAdmin'> {
  lastSeenAt: string | null
  lastPage: string | null
  online: boolean
  /** Conectat acum prin WebSocket, nu doar văzut recent. */
  live: boolean
  /** Administrator prin `ADMIN_EMAILS` — nu poate fi retrogradat din panou. */
  configuredAdmin: boolean
  topAction: string | null
  topPage: string | null
  stats: {
    projects: number
    tasksCreated: number
    tasksCompleted: number
    actions: number
    comments: number
    focusSeconds: number
    minutes: number
    openSessions: number
  }
}

export interface AdminFeedEntry {
  id: string
  type: string
  payload: Record<string, unknown>
  createdAt: string
  project: { id: string; name: string; color: ProjectColor } | null
  actor: Person
}

export interface AdminOverview {
  day: string
  days: number
  generatedAt: string
  totals: {
    users: number
    admins: number
    newToday: number
    newWeek: number
    newRange: number
    onboarded: number
    online: number
    activeToday: number
    activeWeek: number
    activeRange: number
    projects: number
    archivedProjects: number
    tasks: number
    completedTasks: number
    overdueTasks: number
    comments: number
    subtasks: number
    focusSeconds: number
    openSessions: number
  }
  online: (Person & { lastSeenAt: string | null; lastPage: string | null; live: boolean })[]
  series: {
    date: string
    signups: number
    activeUsers: number
    tasksCreated: number
    tasksCompleted: number
    focusSeconds: number
  }[]
  actions: { type: string; count: number; users: number }[]
  pages: { page: string; visits: number; minutes: number; users: number }[]
  leaders: (Person & { actions: number; focusSeconds: number; minutes: number })[]
  recentSignups: (Person & { createdAt: string; onboarded: boolean })[]
  feed: AdminFeedEntry[]
}

export interface AdminUserDetail {
  user: AdminUser & { bio: string; timezone: string }
  actions: { type: string; count: number }[]
  pages: { page: string; visits: number; minutes: number }[]
  series: { date: string; actions: number; focusSeconds: number; minutes: number }[]
  projects: {
    id: string
    name: string
    color: ProjectColor
    role: Role
    archived: boolean
    joinedAt: string
    total: number
    open: number
    members: number
  }[]
  sessions: SessionInfo[]
  activity: AdminFeedEntry[]
}
