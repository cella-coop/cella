import type { Db } from './index.ts'

// Whether this scope turned on a change flag of `feat`, one its
// `feat.toml` declares (`flags`), as the notary's `cella.flagged` reads
// it: a feat's server branches on it while the change behind it is not
// yet whole, and the commit that makes it whole removes the flag and the
// branch together. A flag the build does not declare is refused, never
// read as off.
export async function flagged(db: Db, feat: string, name: string): Promise<boolean> {
  const { rows } = await db.query<{ flagged: boolean }>('SELECT cella.flagged($1, $2) AS flagged', [feat, name])
  return rows[0].flagged
}

// Each change flag the build declares, `<feat>.<name>`, and whether this
// scope turned it on, as the shell hands them to the client.
export async function flags(db: Db): Promise<Record<string, boolean>> {
  const { rows } = await db.query<{ flags: Record<string, boolean> }>('SELECT cella.flags() AS flags')
  return rows[0].flags
}
