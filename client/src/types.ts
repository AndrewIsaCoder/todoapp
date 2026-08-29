export type Priority = 'High' | 'Medium' | 'Low'
export type Role = 'owner' | 'editor' | 'viewer'
export type ProjectColor = 'slate' | 'rose' | 'amber' | 'emerald' | 'sky' | 'violet'

export interface User {
  id: string
  email: string
  name: string
  avatarHue: number
}

export interface Member extends User {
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
