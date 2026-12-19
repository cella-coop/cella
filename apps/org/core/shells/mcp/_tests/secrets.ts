// TEST-ONLY. The operating system's keystore as a test runs one: a D-Bus
// session bus and gnome-keyring's Secret Service on it, in the
// foreground, their keyring on disk in a fresh directory, unlocked by a
// test password, ended by their PIDs. `restart` ends both and starts them
// again on the same keyring, as a machine's restart does; `env` is what a
// shell spawned against it is given, its bus alone. The e2e scenario
// `mcp` starts its own the same way.
//
// A socket's path holds 107 bytes, and a temporary directory can be
// deeper than that leaves room for, as the merge pass's is: the bus
// listens on an abstract socket named by the directory and the test's
// process, and gnome-keyring makes its control socket at a path relative
// to the directory, its working directory. Every wait has a limit,
// `LIMIT`: a daemon that does not answer within it is stopped with the
// others, and `secrets` fails naming it and what it said, never leaving a
// process that keeps the test's own alive.

import { spawn, execFile, type ChildProcess } from 'node:child_process'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { createInterface } from 'node:readline'
import { promisify } from 'node:util'

export interface Secrets {
  env: { DBUS_SESSION_BUS_ADDRESS: string }
  // `secret-tool` run against it, as any program of the person's can.
  tool(...args: string[]): Promise<string>
  restart(): Promise<void>
  stop(): Promise<void>
}

// How long a daemon or a `secret-tool` call is waited on, in ms.
const LIMIT = 5000

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function end(child: ChildProcess) {
  if (child.exitCode === null && child.signalCode === null) {
    const exited = new Promise((r) => child.once('exit', r))
    child.kill()
    await exited
  }
}

// `name` spawned with `args`, what it says on stderr kept.
function daemon(name: string, args: string[], options: { env: NodeJS.ProcessEnv; cwd: string }) {
  const child = spawn(name, args, { ...options, stdio: ['pipe', 'pipe', 'pipe'] })
  let said = ''
  child.stderr!.on('data', (c) => (said += c))
  return { name, child, said: () => said.trim() }
}

// The first line `d` prints that `wanted` matches, within `LIMIT`, or an
// error naming it, why it did not answer and what it said.
function answer(d: ReturnType<typeof daemon>, wanted: (line: string) => boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    let done = false
    const settle = (fn: () => void) => {
      if (!done) {
        done = true
        clearTimeout(timer)
        fn()
      }
    }
    const fail = (why: string) => settle(() => reject(new Error(`${d.name} ${why}${d.said() ? `, saying: ${d.said()}` : ', saying nothing'}`)))
    const timer = setTimeout(() => fail(`did not answer within ${LIMIT} ms`), LIMIT)
    createInterface({ input: d.child.stdout! }).on('line', (line) => wanted(line) && settle(() => resolve(line)))
    d.child.once('exit', (code, signal) => fail(`exited ${code ?? signal} before it answered`))
    d.child.once('error', (e) => fail(`could not start: ${e.message}`))
  })
}

export async function secrets(): Promise<Secrets> {
  const dir = await mkdtemp(join(tmpdir(), 'cella-mcp-'))
  await mkdir(join(dir, 'run'), { mode: 0o700 })
  const env = { DBUS_SESSION_BUS_ADDRESS: `unix:abstract=${basename(dir)}-${process.pid}` }
  const daemons = { ...process.env, ...env, HOME: dir, XDG_DATA_HOME: join(dir, 'data'), XDG_RUNTIME_DIR: join(dir, 'run') }
  const run = (args: string[]) => promisify(execFile)('secret-tool', args, { env: { ...process.env, ...env }, timeout: LIMIT })
  const tool = async (...args: string[]) => (await run(args)).stdout
  let children: ChildProcess[] = []

  const stop = async () => {
    for (const child of children.reverse()) {
      await end(child)
    }
    children = []
  }
  const start = async () => {
    const dbus = daemon('dbus-daemon', ['--session', `--address=${env.DBUS_SESSION_BUS_ADDRESS}`, '--nofork', '--nopidfile', '--print-address'], { env: daemons, cwd: dir })
    children = [dbus.child]
    await answer(dbus, (line) => line.startsWith('unix:'))
    const keyring = daemon('gnome-keyring-daemon', ['--foreground', '--components=secrets', '--unlock', '--control-directory=run/keyring'], { env: daemons, cwd: dir })
    children.push(keyring.child)
    keyring.child.stdin!.end('test')
    await answer(keyring, (line) => line.startsWith('GNOME_KEYRING_CONTROL='))
    // The Secret Service answers a lookup of nothing with no error once
    // it is on the bus.
    const until = Date.now() + LIMIT
    for (;;) {
      const said = await run(['lookup', 'application', 'cella', 'agent', 'probe']).then(
        () => '',
        (e: { killed?: boolean; stderr?: string }) => (e.killed ? `secret-tool did not answer within ${LIMIT} ms` : (e.stderr ?? '').trim()),
      )
      if (!said) {
        return
      }
      if (Date.now() > until) {
        throw new Error(`gnome-keyring-daemon's Secret Service did not answer within ${LIMIT} ms: ${said}${keyring.said() ? `; gnome-keyring-daemon said: ${keyring.said()}` : ''}`)
      }
      await wait(20)
    }
  }
  const started = async () => {
    try {
      await start()
    } catch (e) {
      await stop()
      throw e
    }
  }

  try {
    await started()
  } catch (e) {
    await rm(dir, { recursive: true, force: true })
    throw e
  }
  return {
    env,
    tool,
    restart: async () => {
      await stop()
      await started()
    },
    stop: async () => {
      await stop()
      await rm(dir, { recursive: true, force: true })
    },
  }
}
