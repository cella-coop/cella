// MCP over stdio: JSON-RPC 2.0, one message to a line. It answers
// `initialize` with the revision the client asked for where it is one of
// these, `ping`, `tools/list` and `tools/call`; a notification gets no
// answer. Revision 2026-07-28 drops the handshake and carries its version
// on every request, so a request is answered whether or not `initialize`
// came first. Tool calls run one at a time, in the order they came, so a
// renewal and the write after it never cross another's.

import { createInterface } from 'node:readline'
import type { Readable, Writable } from 'node:stream'
import type { Session } from './sessions.ts'
import type { Result, Tool } from './tools.ts'

export const REVISIONS = ['2025-06-18', '2025-11-25', '2026-07-28']

const LATEST = REVISIONS.at(-1)!

type Id = string | number | null

interface Message {
  jsonrpc?: string
  id?: Id
  method?: unknown
  params?: Record<string, unknown>
}

export interface Answer {
  jsonrpc: '2.0'
  id: Id
  result?: unknown
  error?: { code: number; message: string }
}

const ok = (id: Id, result: unknown): Answer => ({ jsonrpc: '2.0', id, result })
const err = (id: Id, code: number, message: string): Answer => ({ jsonrpc: '2.0', id, error: { code, message } })

export class Server {
  #session: Session
  #tools: Map<string, Tool>
  #queue: Promise<unknown> = Promise.resolve()

  constructor(session: Session, tools: Tool[]) {
    this.#session = session
    this.#tools = new Map(tools.map((t) => [t.name, t]))
  }

  // The answer to one line, or none for a notification.
  async handle(line: string): Promise<Answer | undefined> {
    let m: Message
    try {
      m = JSON.parse(line) as Message
    } catch {
      return err(null, -32700, 'the line is no JSON')
    }
    if (!m || typeof m !== 'object' || Array.isArray(m) || m.jsonrpc !== '2.0' || typeof m.method !== 'string') {
      return err(m && typeof m === 'object' && 'id' in m ? (m.id ?? null) : null, -32600, 'a request is one JSON-RPC 2.0 object with a method')
    }
    if (!('id' in m) || m.id === undefined) {
      return undefined
    }
    const id = m.id
    const params = m.params && typeof m.params === 'object' ? m.params : {}
    switch (m.method) {
      case 'initialize': {
        const asked = params.protocolVersion
        return ok(id, {
          protocolVersion: typeof asked === 'string' && REVISIONS.includes(asked) ? asked : LATEST,
          capabilities: { tools: {} },
          serverInfo: { name: 'cella', version: '1' },
          instructions: `You act in a coop as the agent ${this.#session.agent}, each write signed by your own key. Run calls first to see what this coop serves.`,
        })
      }
      case 'ping':
        return ok(id, {})
      case 'tools/list':
        return ok(id, { tools: [...this.#tools.values()].map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) })
      case 'tools/call': {
        const tool = this.#tools.get(String(params.name))
        if (!tool) {
          return err(id, -32602, `no tool ${String(params.name)}: the tools are ${[...this.#tools.keys()].join(', ')}`)
        }
        const args = params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments) ? (params.arguments as Record<string, unknown>) : {}
        const ran = this.#queue.then(() => this.#run(tool, args))
        this.#queue = ran.catch(() => undefined)
        return ok(id, await ran)
      }
      default:
        return err(id, -32601, `no method ${m.method}`)
    }
  }

  async #run(tool: Tool, args: Record<string, unknown>): Promise<Result> {
    try {
      return await tool.run(this.#session, args)
    } catch (e) {
      return { content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }], isError: true }
    }
  }

  // Serves `input`'s lines on `output` until `input` ends, each answer
  // written as it is ready; resolves once every answer is written.
  serve(input: Readable, output: Writable): Promise<void> {
    const pending = new Set<Promise<void>>()
    const lines = createInterface({ input, crlfDelay: Infinity })
    lines.on('line', (line) => {
      if (!line.trim()) {
        return
      }
      const p = this.handle(line).then((a) => {
        if (a) {
          output.write(`${JSON.stringify(a)}\n`)
        }
      })
      pending.add(p)
      void p.finally(() => pending.delete(p))
    })
    return new Promise((resolve) => lines.once('close', () => void Promise.all(pending).then(() => resolve())))
  }
}
