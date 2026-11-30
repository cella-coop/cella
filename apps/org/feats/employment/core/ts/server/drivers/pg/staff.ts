import type { Db } from '@cella/org-db'
import type { Open, Staff } from '../../ports/index.ts'

// The Staff port over `employment.*`, on a write's transaction.
export const postgres: Open = (tx: Db): Staff => ({
  async taken(address) {
    const taken = await tx.query('SELECT FROM employment.worker WHERE address = $1', [address])
    return !!taken.rowCount
  },

  async hire(input) {
    const { rows } = await tx.query<{ hired: string }>(
      `INSERT INTO employment.worker (address, name, job, contract, start, until, minutes, hired)
       VALUES ($1, $2, $3, $4, $5, $6, $7, cella.verdict_date()) RETURNING to_char(hired, 'YYYY-MM-DD') AS hired`,
      [input.worker, input.name, input.job, input.contract, input.start, input.until ?? null, input.minutes],
    )
    return rows[0].hired
  },

  async circle(address) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM employment.worker WHERE address = $1', [address])
    return rows[0]?.circle ?? null
  },
})
