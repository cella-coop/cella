// A TEST-ONLY trace of what a scenario reaches, which `cella test e2e`
// loads into the scenario and every node it starts (`NODE_OPTIONS=--import`)
// where it traces, as `--overlap` and the whole e2e do, never into `cella
// serve`: named a file by `CELLA_E2E_TRACE`, each process appends to it,
// once each, a line `command <op>` for each write it submits to the notary,
// `cella.submit`'s or `cella.follow`'s, refused or not; `read
// <schema>.<name>` for each relation a query's text names, of which the run
// keeps those the database holds; `route <method> <path>` for each request
// its server answers, a remote function by its id, its assets left out,
// which the run matches against the shell's route tree; and `file <path>`
// for each file of the checkout it loads as a module or reads, outside
// `node_modules` and this file, which the whole e2e keeps as what the
// scenario was seen to reach (`src/observed.rs`).

import fs, { appendFileSync } from 'node:fs'
import http from 'node:http'
import { registerHooks, syncBuiltinESMExports } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const file = process.env.CELLA_E2E_TRACE

// The checkout this file sits in, `<root>/apps/org/core/shells/web/_e2e/`.
const self = fileURLToPath(import.meta.url)
const root = resolve(self, '../../../../../../..')

const seen = new Set<string>()
const note = (line: string) => {
  if (seen.has(line) || !file) return
  seen.add(line)
  appendFileSync(file, `${line}\n`)
}

// A path as its route: `/_app/remote/<hash>/<name>` without its payload, a
// page's data as its page.
export function route(url: string): string | undefined {
  const path = url.split('?')[0].replace(/\/__data\.json$/, '') || '/'
  if (path.startsWith('/_app/remote/')) return path.split('/').slice(0, 5).join('/')
  if (path.startsWith('/_app/') || /\.(js|css|map|woff2?|ttf|otf|svg|png|jpe?g|gif|webp|ico|txt|webmanifest)$/i.test(path)) return undefined
  return path
}

if (file) {
  const query = pg.Client.prototype.query as (...args: unknown[]) => unknown
  pg.Client.prototype.query = function (this: pg.Client, ...args: unknown[]) {
    const [first, second] = args
    const config = typeof first === 'object' && first !== null ? (first as { text?: unknown; values?: unknown }) : undefined
    const text = typeof first === 'string' ? first : config?.text
    const values = Array.isArray(second) ? second : config?.values
    if (typeof text === 'string') {
      const op = /cella\.(submit|follow)\(/.test(text) && Array.isArray(values) ? values[0] : undefined
      if (typeof op === 'string') note(`command ${op}`)
      else if (/^\s*(WITH|SELECT)\b/i.test(text)) {
        for (const [, schema, name] of text.matchAll(/\b([a-z_][a-z0-9_]*)\.([a-z_][a-z0-9_]*)\b/g)) note(`read ${schema}.${name}`)
      }
    }
    return query.apply(this, args)
  } as typeof pg.Client.prototype.query

  const emit = http.Server.prototype.emit as (...args: unknown[]) => boolean
  http.Server.prototype.emit = function (this: http.Server, event: string | symbol, ...args: unknown[]) {
    if (event === 'request') {
      const req = args[0] as http.IncomingMessage
      const path = route(req.url ?? '/')
      if (path) note(`route ${req.method} ${path}`)
    }
    return emit.apply(this, [event, ...args])
  } as typeof http.Server.prototype.emit

  // A file of the checkout, by its absolute path, where it is one: what a
  // module's URL or a read's path names, outside `node_modules` and this
  // file; the run keeps those git tracks.
  const checkout = (at: unknown) => {
    const path = at instanceof URL ? (at.protocol === 'file:' ? fileURLToPath(at) : undefined) : typeof at === 'string' ? (at.startsWith('file:') ? fileURLToPath(at) : resolve(at)) : undefined
    if (path && path.startsWith(`${root}/`) && path !== self && !path.includes('/node_modules/')) note(`file ${path}`)
  }

  registerHooks({
    load(url, context, next) {
      checkout(url)
      return next(url, context)
    },
  })

  // Each read by a path, whichever of fs's readers takes it; the readers
  // a module imported by name see these too (`syncBuiltinESMExports`).
  const readFileSync = fs.readFileSync
  fs.readFileSync = function (this: unknown, ...args: unknown[]) {
    checkout(args[0])
    return (readFileSync as (...a: unknown[]) => unknown).apply(this, args)
  } as typeof fs.readFileSync
  const readFile = fs.readFile
  fs.readFile = function (this: unknown, ...args: unknown[]) {
    checkout(args[0])
    return (readFile as (...a: unknown[]) => unknown).apply(this, args)
  } as typeof fs.readFile
  const createReadStream = fs.createReadStream
  fs.createReadStream = function (this: unknown, ...args: unknown[]) {
    checkout(args[0])
    return (createReadStream as (...a: unknown[]) => unknown).apply(this, args)
  } as typeof fs.createReadStream
  const promised = fs.promises.readFile
  fs.promises.readFile = function (this: unknown, ...args: unknown[]) {
    checkout(args[0])
    return (promised as (...a: unknown[]) => unknown).apply(this, args)
  } as typeof fs.promises.readFile
  syncBuiltinESMExports()
}
