// TEST-ONLY. An MCP client as an agent's harness runs one: the shell's
// entry spawned with node, a JSON-RPC request a line on its stdin, each
// answer read by its id from its stdout, and the device line it writes
// on its stderr; the keystore it keeps its key in is the Secret Service on
// the session bus `bus`.

import { spawn, type ChildProcess } from 'node:child_process'
import { createInterface } from 'node:readline'

const entry = new URL('../src/main.ts', import.meta.url).pathname

export interface Client {
  child: ChildProcess
  // The device the shell said it signs with.
  device: string
  // Every line it wrote on stdout.
  lines: string[]
  request(method: string, params?: unknown): Promise<{ result?: any; error?: { code: number; message: string } }>
  notify(method: string, params?: unknown): void
  send(line: string): Promise<any>
  stop(): Promise<void>
}

export async function client(server: string, agent: string, bus: string): Promise<Client> {
  const child = spawn(process.execPath, [entry, '--server', server, '--agent', agent], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: bus } })
  const waiting = new Map<unknown, (a: any) => void>()
  const lines: string[] = []
  createInterface({ input: child.stdout! }).on('line', (line) => {
    lines.push(line)
    const a = JSON.parse(line) as { id: unknown }
    waiting.get(a.id)?.(a)
    waiting.delete(a.id)
  })
  const device = await new Promise<string>((resolve, reject) => {
    let said = ''
    child.stderr!.on('data', (c) => {
      said += c
      const m = said.match(/^cella mcp: (\S+) signs with device ([0-9a-f]{64})$/m)
      if (m) {
        resolve(m[2]!)
      }
    })
    child.once('exit', (code) => reject(new Error(`cella mcp exited ${code}: ${said}`)))
  })
  let n = 0
  const send = (line: string, id: unknown) =>
    new Promise<any>((resolve) => {
      waiting.set(id, resolve)
      child.stdin!.write(`${line}\n`)
    })
  return {
    child,
    device,
    lines,
    request: (method, params) => {
      const id = ++n
      return send(JSON.stringify({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) }), id)
    },
    notify: (method, params) => {
      child.stdin!.write(`${JSON.stringify({ jsonrpc: '2.0', method, ...(params === undefined ? {} : { params }) })}\n`)
    },
    send: (line) => send(line, null),
    stop: async () => {
      if (child.exitCode === null && child.signalCode === null) {
        const exited = new Promise((r) => child.once('exit', r))
        child.stdin!.end()
        await exited
      }
    },
  }
}
