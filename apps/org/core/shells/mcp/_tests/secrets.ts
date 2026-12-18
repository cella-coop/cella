// TEST-ONLY. The operating system's keystore as a test runs one: a D-Bus
// session bus and gnome-keyring's Secret Service on it, in the
// foreground, their keyring on disk in a fresh directory, unlocked by a
// test password, ended by their PIDs. `restart` ends both and starts them
// again on the same keyring, as a machine's restart does; `env` is what a
// shell spawned against it is given, its bus alone.

import { spawn, execFile, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { promisify } from 'node:util'

export interface Secrets {
  env: { DBUS_SESSION_BUS_ADDRESS: string }
  // `secret-tool` run against it, as any program of the person's can.
  tool(...args: string[]): Promise<string>
  restart(): Promise<void>
  stop(): Promise<void>
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function end(child: ChildProcess) {
  if (child.exitCode === null && child.signalCode === null) {
    const exited = new Promise((r) => child.once('exit', r))
    child.kill()
    await exited
  }
}

export async function secrets(): Promise<Secrets> {
  const dir = await mkdtemp(join(tmpdir(), 'cella-mcp-'))
  const run = join(dir, 'run')
  await mkdir(run, { mode: 0o700 })
  const bus = join(dir, 'bus')
  const env = { DBUS_SESSION_BUS_ADDRESS: `unix:path=${bus}` }
  const daemons = { ...process.env, ...env, HOME: dir, XDG_DATA_HOME: join(dir, 'data'), XDG_RUNTIME_DIR: run }
  const tool = async (...args: string[]) => (await promisify(execFile)('secret-tool', args, { env: { ...process.env, ...env } })).stdout
  let children: ChildProcess[] = []

  const start = async () => {
    const dbus = spawn('dbus-daemon', ['--session', `--address=${env.DBUS_SESSION_BUS_ADDRESS}`, '--nofork', '--nopidfile'], { stdio: 'ignore', env: daemons })
    children = [dbus]
    for (let i = 0; i < 250 && !existsSync(bus) && dbus.exitCode === null; i++) {
      await wait(20)
    }
    if (!existsSync(bus)) {
      throw new Error(`dbus-daemon made no socket at ${bus}`)
    }
    const keyring = spawn('gnome-keyring-daemon', ['--foreground', '--components=secrets', '--unlock', `--control-directory=${join(run, 'keyring')}`], { stdio: ['pipe', 'pipe', 'ignore'], env: daemons })
    children.push(keyring)
    keyring.stdin!.end('test')
    await new Promise<void>((resolve, reject) => {
      createInterface({ input: keyring.stdout! }).on('line', (line) => line.startsWith('GNOME_KEYRING_CONTROL=') && resolve())
      keyring.once('exit', (code) => reject(new Error(`gnome-keyring-daemon exited ${code} before it answered`)))
    })
    for (let i = 0; ; i++) {
      const probe = await promisify(execFile)('secret-tool', ['lookup', 'application', 'cella', 'agent', 'probe'], { env: { ...process.env, ...env } }).then(
        () => '',
        (e: { stderr?: string }) => e.stderr ?? '',
      )
      if (!probe.trim()) {
        break
      }
      if (i === 250) {
        throw new Error(`the Secret Service never answered: ${probe}`)
      }
      await wait(20)
    }
  }
  const stop = async () => {
    for (const child of children.reverse()) {
      await end(child)
    }
    children = []
  }

  await start()
  return {
    env,
    tool,
    restart: async () => {
      await stop()
      await rm(bus, { force: true })
      await start()
    },
    stop: async () => {
      await stop()
      await rm(dir, { recursive: true, force: true })
    },
  }
}
