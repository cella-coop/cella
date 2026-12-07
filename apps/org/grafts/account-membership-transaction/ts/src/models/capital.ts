import type { Tone } from '@cella/org-ui'

// What an associate pays in on their subscription from the bank, in the
// minor units of its currency.
export interface Pay {
  member: string
  cents: number
}

export interface Paid {
  member: string
  currency: string
  amount: number
  entry: string
  // The circle of the capital account it credits, their subscription's.
  circle: string
}

// A departed associate's repayment, by its number.
export interface Repay {
  member: string
  n: number
}

export interface Repaid extends Repay {
  currency: string
  amount: number
  entry: string | null
  // The circle of the member's capital accounts, of one circle as their
  // withdrawal held them.
  circle: string
}

// A payment in on a subscription, as a member's page lists it: from the
// bank, or withheld from their pay.
export interface Payment {
  id: string
  entry: string
  date: string
  amount: number
  via: 'bank' | 'pay'
}

// A repayment of a departed associate's capital, due or paid.
export interface Repayment {
  id: string
  n: number
  due: string
  amount: number
  entry: string | null
  paid: string | null
}

// A repayment made is positive; one still to repay wants a look.
export const repaidTone = (paid: string | null): Tone => (paid ? 'positive' : 'accent')

// A member's capital paid in and out, as their page shows it: what their
// subscription cost, what they paid of it and what is left, what their
// exit cancelled; and, once they left, what they are owed, repaid and
// still to repay, with the repayment that comes next.
export interface Called {
  subscribed: number | null
  paid: number
  unpaid: number
  cancelled: number
  owed: number
  repaid: number
  left: number
  next: number | null
  payments: Payment[]
  repayments: Repayment[]
}

// A member admitted subscribing their shares, citing the motion that
// admitted them.
export interface Subscribe {
  member: string
  motion: string
}

export interface Subscribed {
  member: string
  account: string
  shares: number
  currency: string
  amount: number
  entry: string
}

// A departed associate's capital withdrawn.
export interface Withdraw {
  member: string
  // The motion that excluded them; none where they withdrew by their
  // right and withdraw their own.
  motion?: string
}

// What a withdrawal moved to 4567, what it cancelled of the subscription,
// in the minor units of its currency, and the repayments it drew up.
export interface Withdrawn {
  member: string
  currency: string
  owed: number
  cancelled: number
  repayments: number
  entry: string
  // The circle of the member's capital accounts, of one circle all, as
  // `withdraws` holds them.
  circle: string
}
