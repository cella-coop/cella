import { minor, type Db, type Form, type FormFields } from '@cella/org-db'
import { kinds } from '../drivers/pg/motion.ts'
import { stances, type Arg, type Carried, type Offer, type Propose, type Ranking } from '../../shared/models/motion.ts'
import type { Post } from '../../shared/models/thread.ts'

// The New form's fields: the circle the motion is put to, the person or
// circle it is put in the name of, its title, deadline and reasons, its
// options, one line each, `options`, each perhaps pinning a document's
// version, `pins` in the same order, or attaching a file, `file.<n>`,
// what it decides, its `kind`, the option its action belongs to,
// `option`, and that kind's arguments, a family, each `arg.<name>` its
// kind declares.
export const proposed = {
  circle: { kind: 'text', required: true },
  author: { kind: 'text' },
  title: { kind: 'text', required: true },
  deadline: { kind: 'date', required: true },
  body: { kind: 'text' },
  options: { kind: 'texts' },
  pins: { kind: 'texts' },
  'file.*': { kind: 'file' },
  kind: { kind: 'text' },
  option: { kind: 'number' },
  'arg.*': { kind: 'text' },
} as const satisfies FormFields

// What the New form sends, read into a proposal: the motion, its
// options, and at most one action, of the option it names or of none,
// its kind's arguments in fields named `arg.<name>`, read as the kind
// declares them.
export async function propose(form: Form, db: Db): Promise<Propose> {
  const kind = form.get('kind')
  const actions: Carried[] = []
  const options = offers(form)
  if (kind) {
    const declared = (await kinds(db)).find((k) => k.kind === kind)
    if (!declared) {
      throw new Error(`no motion decides “${kind}”`)
    }
    const option = form.get('option').trim()
    if (option && !(/^\d+$/.test(option) && Number(option) >= 1 && Number(option) <= options.length)) {
      throw new Error(`an action belongs to one of the motion's ${options.length} options, not “${option}”`)
    }
    actions.push({ kind, args: args(form, declared.fields) })
    if (option) {
      options[Number(option) - 1].actions = [1]
    }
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
    ...(options.length ? { options } : {}),
    actions,
  }
}

// The options the New form offers, in order, each a line, perhaps pinning
// the version its `pins` value names, `<ref> <version> <hash>`, or
// attaching the file of its `file.<n>`, never both; a blank line is
// none.
export function offers(form: Form): Offer[] {
  const pins = form.all('pins')
  return form.all('options').flatMap((line, i): Offer[] => {
    const text = line.trim()
    const file = form.file(`file.${i + 1}`)
    const pin = (pins[i] ?? '').trim()
    if (!text) {
      if (pin || file) {
        throw new Error(`option ${i + 1} links a document or a file and says nothing: write it as one line`)
      }
      return []
    }
    if (pin && file) {
      throw new Error(`option ${i + 1} links a document and a file: an option links at most one`)
    }
    const [ref, version, hash] = pin.split(' ')
    if (pin && !(ref && version && hash)) {
      throw new Error(`option ${i + 1} pins “${pin}”, no version of a document`)
    }
    return [{
      text,
      ...(pin ? { link: { ref, version, hash } } : {}),
      ...(file ? { file: { name: file.name, type: file.type.toLowerCase(), bytes: Buffer.from(file.bytes).toString('base64') } } : {}),
    }]
  })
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

// A ranked ballot as the Vote panel sends it, as the acting member: the
// options by their numbers and none of these, `none`, in the order
// ranked, each its place from 1.
export const ranked = { rank: { kind: 'texts', required: true } } as const satisfies FormFields

export function ranking(form: Form, motion: string, member: string): Ranking {
  const ranks: Record<string, number> = {}
  form.all('rank').forEach((r, i) => {
    const name = r.trim()
    if (name !== '' && !(name in ranks)) {
      ranks[name] = i + 1
    }
  })
  return { motion, member, ranks }
}
