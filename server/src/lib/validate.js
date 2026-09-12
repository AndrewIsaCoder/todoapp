import { z } from 'zod'
import { PAGES } from '../services/presence.js'
import { HttpError } from './errors.js'

/** Validează corpul cererii și întoarce datele tipizate. */
export function parse(schema, data) {
  const result = schema.safeParse(data)

  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.') || '(corp)',
      message: issue.message
    }))
    throw HttpError.badRequest('Datele trimise nu sunt valide', details)
  }

  return result.data
}

export const schemas = {
  register: z.object({
    email: z.string().trim().toLowerCase().email('Adresa de email nu este validă'),
    name: z.string().trim().min(2, 'Numele are minim 2 caractere').max(60),
    password: z.string().min(8, 'Parola are minim 8 caractere').max(200)
  }),

  login: z.object({
    email: z.string().trim().toLowerCase().email('Adresa de email nu este validă'),
    password: z.string().min(1, 'Parola este obligatorie')
  }),

  project: z.object({
    name: z.string().trim().min(1, 'Numele proiectului este obligatoriu').max(80),
    color: z.enum(['slate', 'rose', 'amber', 'emerald', 'sky', 'violet']).default('slate')
  }),

  projectUpdate: z
    .object({
      name: z.string().trim().min(1).max(80).optional(),
      color: z.enum(['slate', 'rose', 'amber', 'emerald', 'sky', 'violet']).optional(),
      archived: z.boolean().optional()
    })
    .refine((value) => Object.keys(value).length > 0, 'Nu ai trimis nicio modificare'),

  member: z.object({
    email: z.string().trim().toLowerCase().email('Adresa de email nu este validă'),
    role: z.enum(['editor', 'viewer']).default('editor')
  }),

  memberRole: z.object({
    role: z.enum(['owner', 'editor', 'viewer'])
  }),

  task: z.object({
    title: z.string().trim().min(1, 'Denumirea sarcinii este obligatorie').max(200),
    notes: z.string().max(5000).default(''),
    priority: z.enum(['High', 'Medium', 'Low']).default('Medium'),
    dueDate: z.string().date('Data trebuie să fie de forma AAAA-LL-ZZ').nullable().optional(),
    assigneeId: z.string().uuid().nullable().optional(),
    labelIds: z.array(z.string().uuid()).max(20).default([]),
    estimateMinutes: z.number().int().min(0).max(10000).nullable().optional(),
    afterTaskId: z.string().uuid().nullable().optional()
  }),

  taskUpdate: z
    .object({
      title: z.string().trim().min(1).max(200).optional(),
      notes: z.string().max(5000).optional(),
      priority: z.enum(['High', 'Medium', 'Low']).optional(),
      completed: z.boolean().optional(),
      dueDate: z.string().date('Data trebuie să fie de forma AAAA-LL-ZZ').nullable().optional(),
      assigneeId: z.string().uuid().nullable().optional(),
      labelIds: z.array(z.string().uuid()).max(20).optional(),
      estimateMinutes: z.number().int().min(0).max(10000).nullable().optional()
    })
    .refine((value) => Object.keys(value).length > 0, 'Nu ai trimis nicio modificare'),

  taskMove: z.object({
    afterTaskId: z.string().uuid().nullable(),
    beforeTaskId: z.string().uuid().nullable()
  }),

  label: z.object({
    name: z.string().trim().min(1, 'Numele etichetei este obligatoriu').max(30),
    color: z.enum(['slate', 'rose', 'amber', 'emerald', 'sky', 'violet']).default('slate')
  }),

  comment: z.object({
    body: z.string().trim().min(1, 'Comentariul nu poate fi gol').max(2000)
  }),

  /* --- Profil și cont --- */
  profile: z
    .object({
      name: z.string().trim().min(2, 'Numele are minim 2 caractere').max(60).optional(),
      roleTitle: z.string().trim().max(60).optional(),
      bio: z.string().trim().max(280).optional(),
      timezone: z.string().trim().max(60).optional(),
      avatarHue: z.number().int().min(0).max(359).optional()
    })
    .refine((value) => Object.keys(value).length > 0, 'Nu ai trimis nicio modificare'),

  password: z.object({
    currentPassword: z.string().min(1, 'Parola actuală este obligatorie'),
    newPassword: z.string().min(8, 'Parola nouă are minim 8 caractere').max(200)
  }),

  onboarding: z.object({
    completed: z.boolean().default(true)
  }),

  /* --- Pași dintr-o sarcină --- */
  subtask: z.object({
    title: z.string().trim().min(1, 'Pasul nu poate fi gol').max(140)
  }),

  subtaskUpdate: z
    .object({
      title: z.string().trim().min(1).max(140).optional(),
      done: z.boolean().optional()
    })
    .refine((value) => Object.keys(value).length > 0, 'Nu ai trimis nicio modificare'),

  /* --- Timp lucrat --- */
  timeLog: z.object({
    minutes: z.number().int().min(1, 'Minimul este un minut').max(24 * 60),
    note: z.string().trim().max(140).default('')
  }),

  focusSession: z.object({
    taskId: z.string().uuid().nullable().optional(),
    mode: z.enum(['focus', 'break']).default('focus'),
    seconds: z.number().int().min(10, 'Sesiunea este prea scurtă').max(6 * 60 * 60),
    startedAt: z.string().datetime().optional(),
    note: z.string().trim().max(140).default('')
  }),

  /* --- Prezență și administrare --- */
  heartbeat: z.object({
    // Paginile necunoscute nu strică nimic: se adună sub „other”.
    page: z
      .string()
      .max(40)
      .transform((value) => (PAGES.includes(value) ? value : 'other'))
      .default('other'),
    navigated: z.boolean().default(false)
  }),

  adminUserUpdate: z.object({
    isAdmin: z.boolean()
  })
}

/* ---------------------------------------------------------------
   Preferințele utilizatorului

   Sunt ținute ca JSON într-o singură coloană: se adaugă opțiuni noi fără
   migrări, iar valorile lipsă primesc automat valoarea implicită.
--------------------------------------------------------------- */
export const preferencesSchema = z.object({
  theme: z.enum(['system', 'light', 'dark']).default('system'),
  accent: z.enum(['ink', 'sky', 'violet', 'emerald', 'amber', 'rose']).default('ink'),
  density: z.enum(['comfortable', 'compact']).default('comfortable'),
  weekStart: z.enum(['monday', 'sunday']).default('monday'),
  landing: z.enum(['dashboard', 'today', 'projects']).default('dashboard'),
  defaultPriority: z.enum(['High', 'Medium', 'Low']).default('Medium'),

  focusMinutes: z.number().int().min(5).max(120).default(25),
  shortBreakMinutes: z.number().int().min(1).max(60).default(5),
  longBreakMinutes: z.number().int().min(5).max(60).default(20),
  roundsBeforeLongBreak: z.number().int().min(2).max(8).default(4),
  autoStartBreaks: z.boolean().default(true),
  autoStartFocus: z.boolean().default(false),
  soundEnabled: z.boolean().default(true),
  desktopNotifications: z.boolean().default(false),

  dailyGoal: z.number().int().min(1).max(50).default(5),
  weeklyFocusGoal: z.number().int().min(30).max(3000).default(500)
})

/** Preferințele implicite, folosite pentru conturile noi. */
export const DEFAULT_PREFERENCES = preferencesSchema.parse({})

/** Doar câmpurile trimise; restul rămân neschimbate. */
schemas.preferences = preferencesSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Nu ai trimis nicio preferință')

/**
 * Completează preferințele citite din baza de date.
 * Valorile necunoscute sau stricate sunt înlocuite cu cele implicite.
 */
export function mergePreferences(stored) {
  const raw = typeof stored === 'string' ? safeJson(stored) : (stored ?? {})
  const result = preferencesSchema.safeParse({ ...raw })

  if (result.success) return result.data

  // Un singur câmp invalid nu trebuie să arunce tot obiectul: îl reparăm câmp cu câmp.
  const clean = {}
  for (const [key, value] of Object.entries(raw ?? {})) {
    const field = preferencesSchema.shape[key]
    if (field && field.safeParse(value).success) clean[key] = value
  }
  return preferencesSchema.parse(clean)
}

function safeJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    return {}
  }
}
