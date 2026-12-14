import type { Db } from '@cella/org-db'
import type { Line } from '@cella/org-transaction/models'

// Each amount below is in minor units as Postgres returns it, a string;
// each day is the verdict date, `YYYY-MM-DD`.

// What a draw reads: the day, the currency of the member's allowance, the
// coop's base where none is granted, and the circle of the capital
// account it draws on, null where they hold none.
export interface Drawing {
  day: string
  currency: string
  circle: string | null
}

// What a payment reads: the day, the capital account the member's
// subscription called, null where there is none, its currency and that
// account's circle.
export interface Paying {
  day: string
  account: string | null
  currency: string
  circle: string | null
}

// What a repayment reads: the day, what it repays, null where it is paid
// already, its currency, whether it was drawn up, and the circle of the
// member's capital accounts, null where they hold none.
export interface Repaying {
  day: string
  cents: string | null
  currency: string
  drawn: boolean
  circle: string | null
}

// What a subscription reads of an admitted member: the day, their shares
// and name, the share's value, null where nothing prices it, the currency
// of the capital terms governing the day, what `account.subscribe_flaw`
// finds wrong with the shares, null for nothing, and paid-capital's code.
export interface Subscribing {
  day: string
  shares: number
  name: string
  value: string | null
  currency: string
  flaw: string | null
  parent: string
}

// What a withdrawal reads beside the accounts it empties: the day, what
// the member had not paid of their subscription, null where they have
// none, its currency, and the circle of their capital accounts, null
// where they hold none.
export interface Leaving {
  day: string
  unpaid: string | null
  currency: string
  circle: string | null
}

// What account-membership-transaction's handlers need of storage, said
// by what the graft does and never by how a system does it
// (architecture.md, "Ports and drivers"). Its pg driver,
// `drivers/pg/holdings.ts`, implements it.
export interface Holdings {
  // Reads what a draw on the member's account needs.
  loadDraw(member: string): Promise<Drawing>
  // Records the member's draw, posted as the entry.
  appendDraw(entry: string, member: string, currency: string, cents: number): Promise<void>
  // Reads what a payment on the member's subscription needs.
  loadPay(member: string): Promise<Paying>
  // The lines that pay so much in on a subscription's capital account,
  // by `account_membership_transaction.paying`.
  payLines(account: string, cents: number): Promise<{ account: string; side: Line['side']; cents: string }[]>
  // Records the member's payment from the bank, posted as the entry.
  appendPaid(entry: string, member: string, cents: number, currency: string): Promise<void>
  // Reads what the member's repayment `n` needs.
  loadRepay(member: string, n: number): Promise<Repaying>
  // Marks the member's repayment `n` paid on the verdict date by the entry.
  appendRepaid(member: string, n: number, entry: string): Promise<void>
  // Reads what the member's subscription needs, undefined where they are
  // no member.
  loadSubscribe(member: string): Promise<Subscribing | undefined>
  // Records the member's subscription of their shares in the account,
  // posted as the entry.
  appendSubscription(member: string, account: string, shares: number, entry: string, cents: number, currency: string): Promise<void>
  // The member's capital accounts holding more than nothing, by code,
  // with what each holds.
  loadHeld(member: string): Promise<{ account: string; cents: string }[]>
  // Reads what the member's withdrawal needs beside what they hold.
  loadLeave(member: string): Promise<Leaving>
  // Records what the withdrawal cancelled of the member's subscription.
  appendCancelled(member: string, cents: number): Promise<void>
  // Draws up the member's repayments of what is owed them as the clauses
  // governing the day they exited say, divided evenly to the cent, and
  // returns how many.
  appendRepayments(member: string, owed: number, currency: string): Promise<number>
  // Records the member's withdrawal, posted as the entry.
  appendWithdrawal(member: string, entry: string): Promise<void>
  // The member's repayments as drawn up, in order.
  loadRepayments(member: string): Promise<{ n: number; due: string; cents: string }[]>
  // Whether the associate holds or owes capital to withdraw.
  holds(member: string): Promise<boolean>
}

// Opens the port on a connection or a write's transaction, so its
// statements run where the handler runs.
export type Open = (tx: Db) => Holdings
