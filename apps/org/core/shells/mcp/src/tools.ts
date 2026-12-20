// The coop's served calls as a few broad tools: `calls` lists what the
// server serves, read from its own description, `GET /api/openapi.json`,
// so one shell serves every coop; `call` makes a command as the agent,
// signed by its key; `ask` reads a query or a collection. A tool's
// failure is a result marked `isError`, its reason in its text.

import type { Session, Written } from './sessions.ts'

export interface Result {
  content: { type: 'text'; text: string }[]
  isError?: true
}

export interface Tool {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  run(session: Session, args: Record<string, unknown>): Promise<Result>
}

const said = (text: string, isError = false): Result => ({ content: [{ type: 'text', text }], ...(isError ? { isError: true as const } : {}) })

// A path's name, as the server's routes take one: never a separator, a
// query or a dot segment.
const NAME = /^[A-Za-z0-9][A-Za-z0-9_.@-]*$/

const value = { anyOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] }
const fields = { type: 'object', description: 'the write’s fields by name, each a text or a list of texts', additionalProperties: value }

interface Described {
  paths: Record<string, { get?: { operationId?: string; summary?: string; parameters?: { name: string; required?: boolean }[] }; post?: { summary?: string; requestBody?: unknown } }>
}

// Every form name a command's body may name, from its described body.
function forms(body: unknown): string[] {
  const found = new Set<string>()
  const walk = (x: unknown) => {
    if (x && typeof x === 'object') {
      const o = x as Record<string, unknown>
      const form = (o.properties as Record<string, { enum?: unknown[] }> | undefined)?.form
      for (const e of form?.enum ?? []) {
        found.add(String(e))
      }
      Object.values(o).forEach(walk)
    }
  }
  walk(body)
  return [...found].sort()
}

// Whether a command's described body takes `items`, a plural call.
const plural = (body: unknown) => JSON.stringify(body ?? null).includes('"items"')

// The fields a command's described body declares for its first form, as
// the description names them: each `name:kind`, `?` after one a call may
// leave out, a choice's values after it, a family `<family>.*`, one
// field for each of its names; none where the description declares none,
// as a scope's server built before its forms declared them describes
// it, so its fields are free.
function declared(body: unknown): string[] {
  type Field = { 'x-cella-kind'?: string; 'x-cella-field'?: string; enum?: string[] }
  type Fields = { properties?: Record<string, Field>; patternProperties?: Record<string, Field>; required?: string[]; additionalProperties?: unknown }
  const bodies = ((body as { content?: Record<string, { schema?: { oneOf?: { properties?: { fields?: Fields } }[] } }> } | undefined)?.content?.['application/json']?.schema?.oneOf ?? [])
  const fields = bodies.map((b) => b.properties?.fields).find((f) => f !== undefined)
  if (!fields || fields.additionalProperties !== false) {
    return []
  }
  const named = Object.entries(fields.properties ?? {}).concat(Object.values(fields.patternProperties ?? {}).flatMap((f) => (f['x-cella-field'] ? [[f['x-cella-field'], f] as [string, Field]] : [])))
  return named.map(([name, f]) => `${name}${fields.required?.includes(name) ? '' : '?'}:${f['x-cella-kind'] ?? 'text'}${f.enum ? `(${f.enum.join('|')})` : ''}`)
}

// The described calls, one line each, a command with the fields it
// declares, as the description names them.
export function listed(d: Described): string {
  const commands: string[] = []
  const queries: string[] = []
  const collections: string[] = []
  for (const [path, at] of Object.entries(d.paths ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
    const rel = path.replace(/^\/api\//, '')
    if (at.post) {
      const op = (at.post.summary ?? '').replace(/^the command /, '')
      const named = forms(at.post.requestBody)
      const own = declared(at.post.requestBody)
      commands.push(`${rel} ${op}${plural(at.post.requestBody) ? ' items' : ''}${named.length ? ` form: ${named.join(' | ')}` : ''}${own.length ? ` fields: ${own.join(' ')}` : ''}`)
    }
    const id = at.get?.operationId ?? ''
    if (id.startsWith('ask_')) {
      const args = (at.get?.parameters ?? []).map((p) => `${p.name}${p.required ? '' : '?'}`)
      queries.push(`${rel}${args.length ? ` ?${args.join('&')}` : ''}`)
    } else if (id.startsWith('list_')) {
      collections.push(rel)
    }
  }
  return [
    `commands (call {feat, verb}): ${commands.length}`,
    ...commands,
    `queries (ask {path, args}): ${queries.length}`,
    ...queries,
    `collections (ask {path: "<collection>" or "<collection>/<id>"}): ${collections.length}`,
    collections.join(' '),
  ].join('\n')
}

// A write's outcome as the model reads it, an error where nothing applied.
export function outcome(w: Written): Result {
  const refused = w.status >= 400 || !w.done || ['refused', 'failed'].includes(w.done.state) || Boolean(w.called && !w.called.applied.length && w.called.refused.length)
  return said(JSON.stringify({ status: w.status, ...(w.done ? { done: w.done } : {}), ...(w.called ? { called: w.called } : {}), ...(w.reason ? { reason: w.reason } : {}) }), refused)
}

const texts = (x: unknown): x is Record<string, string | string[]> =>
  Boolean(x) && typeof x === 'object' && !Array.isArray(x) && Object.values(x as object).every((v) => typeof v === 'string' || (Array.isArray(v) && v.every((s) => typeof s === 'string')))

export const tools: Tool[] = [
  {
    name: 'calls',
    description:
      'Lists what this coop serves: each command as feat/verb with its op, whether it takes items and the forms that run it; each query by its path and arguments; each collection. Call it first.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async run(session) {
      const res = await session.request('GET', '/api/openapi.json')
      if (!res.ok) {
        return said(`the server did not describe its calls: ${res.status}`, true)
      }
      return said(listed((await res.json()) as Described))
    },
  },
  {
    name: 'call',
    description:
      'Makes a command as this agent, signed by its own key: POST /api/<feat>/<verb>. A plural command takes items, each its fields and the record it is on; another takes fields and id. Name form where more than one runs it. Answers the outcome, refused with its reason and fix.',
    inputSchema: {
      type: 'object',
      properties: {
        feat: { type: 'string', description: 'the slice, as in calls, such as task' },
        verb: { type: 'string', description: 'the command, such as create' },
        items: { type: 'array', minItems: 1, items: { type: 'object', properties: { id: { type: 'string' }, fields }, additionalProperties: false } },
        fields,
        id: { type: 'string', description: 'the record it is on' },
        form: { type: 'string', description: 'the form that runs it, as calls names it' },
        atomic: { type: 'boolean', description: 'whether the items stand or fall together, where the command leaves it to its caller' },
      },
      required: ['feat', 'verb'],
      additionalProperties: false,
    },
    async run(session, a) {
      const { feat, verb, items, form, atomic, id } = a
      if (typeof feat !== 'string' || !NAME.test(feat) || typeof verb !== 'string' || !NAME.test(verb)) {
        return said('feat and verb are names, as calls lists them', true)
      }
      let body: Record<string, unknown>
      if (items !== undefined) {
        if (!Array.isArray(items) || !items.length || !items.every((i) => i && typeof i === 'object' && (i.id === undefined || typeof i.id === 'string') && (i.fields === undefined || texts(i.fields)))) {
          return said('items is a list of at least one item, each its fields, texts by name, and the record it is on, id', true)
        }
        if (a.fields !== undefined || id !== undefined) {
          return said('a plural call takes items alone, each with its fields and id', true)
        }
        body = { items: items.map((i) => ({ ...(i.id === undefined ? {} : { id: i.id }), fields: i.fields ?? {} })), ...(typeof atomic === 'boolean' ? { atomic } : {}) }
      } else {
        if (a.fields !== undefined && !texts(a.fields)) {
          return said('fields is an object of texts by name', true)
        }
        if (id !== undefined && typeof id !== 'string') {
          return said('id is a text', true)
        }
        body = { fields: a.fields ?? {}, ...(id === undefined ? {} : { id }) }
      }
      if (form !== undefined) {
        if (typeof form !== 'string') {
          return said('form is a text', true)
        }
        body.form = form
      }
      return outcome(await session.write(feat, verb, body))
    },
  },
  {
    name: 'ask',
    description:
      'Reads as this agent: a query, GET /api/<slice>/<query> with its arguments; a collection’s rows, path <collection>; or one item, path <collection>/<id>. Answers its JSON.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'as calls lists it, such as project-task/tasks, tasks or tasks/t-1' },
        args: { type: 'object', description: 'the query’s arguments, or a collection’s view, filter and page', additionalProperties: { type: 'string' } },
      },
      required: ['path'],
      additionalProperties: false,
    },
    async run(session, a) {
      const parts = typeof a.path === 'string' ? a.path.replace(/^\/?(api\/)?/, '').split('/') : []
      if (!parts.length || parts.length > 2 || !parts.every((p) => NAME.test(p))) {
        return said('path is a query’s slice/name, a collection, or a collection/id', true)
      }
      const args = a.args ?? {}
      if (typeof args !== 'object' || Array.isArray(args) || !Object.values(args).every((v) => typeof v === 'string')) {
        return said('args is an object of texts by name', true)
      }
      const search = new URLSearchParams(args as Record<string, string>).toString()
      const res = await session.request('GET', `/api/${parts.map(encodeURIComponent).join('/')}${search ? `?${search}` : ''}`)
      const text = await res.text()
      return said(res.ok ? text : `${res.status}: ${text}`, !res.ok)
    },
  },
]
