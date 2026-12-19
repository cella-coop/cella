import { minor, type Db, type Form, type FormFields } from '@cella/org-db'
import { kinds } from '../drivers/pg/motion.ts'
import { stances, type Arg, type Carried, type Propose } from '../../shared/models/motion.ts'
import type { Post } from '../../shared/models/thread.ts'

// The New form's fields: the circle the motion is put to, the person or
// circle it is put in the name of, its title, deadline and reasons, what
// it decides, its `kind`, and that kind's arguments, a family, each
// `arg.<name>` its kind declares.
export const proposed = {
  circle: { kind: 'text', required: true },
  author: { kind: 'text' },
  title: { kind: 'text', required: true },
  deadline: { kind: 'date', required: true },
  body: { kind: 'text' },
  kind: { kind: 'text' },
  'arg.*': { kind: 'text' },
} as const satisfies FormFields

// What the New form sends, read into a proposal: the motion, and at most
// one action, its kind's arguments in fields named `arg.<name>`, read as
// the kind declares them.
export async function propose(form: Form, db: Db): Promise<Propose> {
  const kind = form.get('kind')
  const actions: Carried[] = []
  if (kind) {
    const declared = (await kinds(db)).find((k) => k.kind === kind)
    if (!declared) {
      throw new Error(`no motion decides “${kind}”`)
    }
    actions.push({ kind, args: args(form, declared.fields) })
  }
  if (!form.get('deadline')) {
    throw new Error('a motion needs a deadline')
  }
  return {
    circle: form.get('circle'),
    ...(form.get('author') ? { author: form.get('author') } : {}),
    title: form.get('title'),
    deadline: form.get('deadline'),
    body: form.get('body'),
    actions,
  }
}

// An action's arguments, each as its kind types it; an empty one is left
// out, for the kind's guard to refuse if it needs it, and a number typed
// as none is given as none, null, for the guard to judge, as a role's
// cap lifted is.
export function args(form: Form, fields: Arg[]): Carried['args'] {
  const out: Carried['args'] = {}
  for (const f of fields) {
    if (f.readonly) {
      continue
    }
    const typed = form.get(`arg.${f.name}`).trim()
    if (!typed) {
      continue
    }
    if (f.type !== 'text' && typed.toLowerCase() === 'none') {
      out[f.name] = null
    } else if (f.type === 'money') {
      try {
        minor(typed)
      } catch (e) {
        throw new Error(`${(e as Error).message}, for ${f.label.toLowerCase()}`)
      }
      out[f.name] = typed
    } else if (f.type === 'number') {
      const n = Number(typed.replace(',', '.'))
      if (!Number.isFinite(n)) {
        throw new Error(`“${typed}” is not a number, for ${f.label.toLowerCase()}`)
      }
      out[f.name] = n
    } else {
      out[f.name] = typed
    }
  }
  return out
}

export const posted = { body: { kind: 'text', required: true }, reply: { kind: 'number' } } as const satisfies FormFields

// A message as the acting member, perhaps answering another: its text, from
// which the table reads the handles it mentions and the documents it links.
export function post(form: Form, motion: string, member: string): Post {
  const body = form.get('body').trim()
  if (!body) {
    throw new Error('a message says something')
  }
  const reply = form.get('reply')
  if (reply && !/^\d+$/.test(reply)) {
    throw new Error(`a reply answers a message by its number, not “${reply}”`)
  }
  return { motion, member, reply: reply ? Number(reply) : null, body }
}

// A stance as the acting member takes it, one of every method's.
export const voted = { stance: { kind: 'text', required: true, values: [...new Set(Object.values(stances).flat())] } } as const satisfies FormFields

// Closing a motion reads no field: its record is the motion.
export const recorded = {} as const satisfies FormFields
