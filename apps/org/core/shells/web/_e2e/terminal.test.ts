// A terminal's key, end to end on a seeded Lanterne through the dev
// server, in each browser (architecture/shells.md, "User commands"): Thomas
// adds the scope to a terminal, `cella scope add`, which asks the server
// which scope it serves and refuses an address of another; `cella device
// enrol` makes the terminal's key in its keystore and prints the link to
// his Account settings and the key's pairing code, the same the page
// derives, and waits. In a browser where he is signed in he opens the
// link, types the code and enrols it, signed by that browser's device;
// the terminal's sign-in then opens, it records the key against the
// scope and exits 0. `cella device revoke` says a device never revokes
// itself and prints the link again; he revokes the terminal there, and
// the terminal, its key no longer opening a session, takes it from the
// keystore and exits 0. Each browser's terminal is its own, a config
// directory and a TEST-ONLY keystore directory of its own
// (`CELLA_TEST_KEYSTORE`), since no Secret Service runs where the gates
// do. Run by `cella test e2e terminal`.
// covers: core

import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'

const thomas = 'thomas@lanterne.example'

// A run of this cella as a terminal runs it, in its own config and
// keystore: what it printed as it goes, and its exit once done.
function terminal(env: Record<string, string>, args: string[]) {
  const child = spawn(process.env.CELLA_BIN!, args, { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] })
  let out = ''
  let err = ''
  child.stdout.on('data', (d: Buffer) => (out += d.toString()))
  child.stderr.on('data', (d: Buffer) => (err += d.toString()))
  const done = new Promise<number | null>((resolve, reject) => {
    child.on('error', reject)
    child.on('close', resolve)
  })
  return {
    said: () => out,
    done: async () => ({ code: await done, out, err }),
    // Waits until it has printed what `seen` matches, or fails with all it said.
    until: async (seen: RegExp) => {
      for (let i = 0; i < 300; i++) {
        const m = out.match(seen)
        if (m) return m
        if (child.exitCode !== null) break
        await new Promise((r) => setTimeout(r, 100))
      }
      throw new Error(`the terminal never printed ${seen}:\n${out}\n${err}`)
    },
  }
}

eachBrowser((name, launch) => {
  test(`${name}: Thomas enrols a terminal's key from a signed-in browser by its link and code, and revokes it from there`, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cella-terminal-'))
    const env = { XDG_CONFIG_HOME: join(dir, 'config'), CELLA_TEST_KEYSTORE: join(dir, 'keystore') }
    const label = `terminal (${name})`
    const su = new pg.Client()
    await su.connect()
    const { base, stop } = await serve()
    const browser = await launch()
    try {
      const other = await terminal(env, ['scope', 'add', 'ana@elsewhere.example', base]).done()
      assert.equal(other.code, 1, other.out)
      assert.match(other.err, /serves the scope lanterne\.example, not ana@elsewhere\.example's/)
      const added = await terminal(env, ['scope', 'add', thomas, base]).done()
      assert.equal(added.code, 0, added.err)

      const enrol = terminal(env, ['device', 'enrol', '--label', label, '--wait', '120'])
      const [, link] = await enrol.until(/^ {2}(http\S+)$/m)
      const [, code] = await enrol.until(/^ {2}code (\w{3}-\w{3})$/m)
      const key = new URL(link).searchParams.get('enrol')!
      assert.match(key, /^[0-9a-f]{64}$/)
      assert.equal(new URL(link).pathname, '/settings/account')
      assert.deepEqual(readdirSync(env.CELLA_TEST_KEYSTORE), [thomas], 'the key is held under his address')

      const context = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, base, thomas)
      const page = await context.newPage()
      await page.goto(link)
      await hydrated(page)
      assert.equal(await page.getByLabel('Name for it').inputValue(), label, 'the link names the key')
      await page.getByLabel('Code on the new browser').fill(code.toLowerCase())
      await page.getByRole('button', { name: 'Enrol this browser' }).click()
      const enrolled = await enrol.done()
      assert.equal(enrolled.code, 0, enrolled.out + enrolled.err)
      assert.match(enrolled.out, new RegExp(`enrolled ${label.replace(/[()]/g, '\\$&')} for ${thomas}, key ${key.slice(0, 16)}`))

      const row = async () =>
        (
          await su.query<{ address: string; by: string | null; revoked: string | null }>(
            `SELECT address, encode(enrolled_by, 'hex') AS by, revoked::text FROM person.device WHERE key = decode($1, 'hex')`,
            [key],
          )
        ).rows[0]
      const device = await row()
      assert.equal(device?.address, thomas, 'the keyring holds the terminal’s key under his address')
      assert.equal(device.revoked, null)
      const by = await su.query(`SELECT 1 FROM person.device WHERE key = decode($1, 'hex') AND address = $2 AND revoked IS NULL`, [device.by, thomas])
      assert.equal(by.rowCount, 1, 'enrolled by a current key of his, the browser’s')
      const listed = await terminal(env, ['scope', 'list']).done()
      assert.match(listed.out, new RegExp(`^\\* ${thomas} {2}${base} {2}terminal \\(${name}\\), key ${key.slice(0, 16)}$`, 'm'))

      const again = await terminal(env, ['device', 'enrol', '--label', 'twice']).done()
      assert.equal(again.code, 1)
      assert.match(again.err, /enrolled already/)

      const revoke = terminal(env, ['device', 'revoke', '--wait', '120'])
      await revoke.until(/A device never revokes itself/)
      const [, back] = await revoke.until(/^ {2}(http\S+)$/m)
      assert.equal(back, `${base}/settings/account`)
      await page.goto(back)
      await hydrated(page)
      await page.getByRole('button', { name: `Revoke ${label}` }).click()
      const revoked = await revoke.done()
      assert.equal(revoked.code, 0, revoked.out + revoked.err)
      assert.match(revoked.out, /revoked; this terminal holds no key for thomas@lanterne\.example/)
      assert.notEqual((await row())?.revoked, null, 'the keyring revoked it')
      assert.equal(existsSync(join(env.CELLA_TEST_KEYSTORE, thomas)), false, 'the keystore holds it no more')
      const after = await terminal(env, ['scope', 'list']).done()
      assert.match(after.out, new RegExp(`^\\* ${thomas} {2}${base} {2}no device enrolled$`, 'm'))
      await context.close()
    } finally {
      await browser.close()
      await stop()
      await su.end()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
