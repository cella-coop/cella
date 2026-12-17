import { whole, type Db } from '@cella/org-db'
import type { Account, Drawing } from '../../../shared/models/draw.ts'

// Each member's account on their page, for each member of the ids it
// reads, in their order: their draws and what is left of their limit,
// their capital's balance in the books and the entry that subscribed it,
// and whether `actor` is that member.
export async function account(db: Db, members: readonly string[], actor: string | null): Promise<Account[]> {
  const { rows } = await db.query<{ member: string; account: string | null; frozen: boolean; allowance: string | null; drawn: string; balance: string; subscribed: string | null }>(
    `SELECT w.member, w.account, w.frozen, w.allowance, w.drawn,
            coalesce((SELECT sum(CASE l.side WHEN 'credit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END)
                      FROM transaction.lines l WHERE l.account = w.account), 0) AS balance,
            s.entry AS subscribed
     FROM account_membership_transaction.drawn w
     LEFT JOIN account_membership_transaction.subscription s ON s.member = w.member
     WHERE w.member = ANY($1::text[])`,
    [members],
  )
  const draws = await db.query<Drawing & { member: string }>(
    `SELECT d.member, d.entry AS id, d.entry, to_char(e.date, 'YYYY-MM-DD') AS date, cella.minor(d.amount) AS amount
     FROM account_membership_transaction.draw d JOIN transaction.entries e ON e.id = d.entry
     WHERE d.member = ANY($1::text[]) ORDER BY e.date DESC, d.entry DESC`,
    [members],
  )
  return members.map((member) => {
    const a = rows.find((r) => r.member === member)
    return {
      account: a?.account ?? null,
      frozen: a?.frozen ?? false,
      allowance: whole(a?.allowance, true),
      drawn: whole(a?.drawn ?? 0),
      balance: whole(a?.balance ?? 0),
      subscribed: a?.subscribed ?? null,
      own: actor === member,
      draws: draws.rows.filter((d) => d.member === member).map(({ member: _, ...d }) => ({ ...d, amount: whole(d.amount) })),
    }
  })
}
