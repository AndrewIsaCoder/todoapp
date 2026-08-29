import { z } from 'zod'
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
      labelIds: z.array(z.string().uuid()).max(20).optional()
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
  })
}
