import type { Db } from '@cella/org-db'

// The verdict date, the day a founding written now settles on, whose
// year numbers its founding motion.
export async function today(db: Db): Promise<string> {
  const { rows } = await db.query<{ day: string }>(`SELECT to_char(cella.verdict_date(), 'YYYY-MM-DD') AS day`)
  return rows[0].day
}
