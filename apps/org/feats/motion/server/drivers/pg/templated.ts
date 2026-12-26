import type { Db } from '@cella/org-db'

// The feats the coop has installed, the builtins among them
// (`circle.installed()`), which a template's install is expanded against.
export async function installed(db: Db): Promise<string[]> {
  const { rows } = await db.query<{ feat: string }>('SELECT f AS feat FROM circle.installed() f ORDER BY f')
  return rows.map((r) => r.feat)
}

// The legal form the coop's founding names (`motion.founded`), read from
// the log's first entry, which no later entry changes; null where the log
// holds none.
export async function founded(db: Db): Promise<string | null> {
  const { rows } = await db.query<{ form: string | null }>('SELECT motion.founded() AS form')
  return rows[0]?.form ?? null
}
