import { rule, type Day } from '@cella/org-models'

// Account-membership-payslip-transaction's rules, declared once as data
// (architecture/record-changes.md, "Rules, enforced twice"). Its guards in `server/drivers/pg/` are
// the authority, run by the notary; its pg driver lists them and compiles
// each rule to the `WHEN` its guard refuses under, and its conformance
// test holds the two equal, and refusing and allowing alike. What a pay
// run withheld against what its associates owe and its payment posted
// reads every instalment of the month and the entry's lines, several
// records: that guard is SQL's alone.

// What `account_membership_payslip_transaction.spreads` judges: the
// associate the payload names, what they still owe on their
// subscription, the capital's terms in force, the plan as the write
// leaves it and the instalments their pay withheld before, each null
// where there is none, and who wrote it when.
export interface Planning {
  member: string | null
  // The instalments the payload asks.
  instalments: number | null
  // Their subscription called, and what of it is unpaid, in cents.
  called: string | null
  unpaid: number | null
  // The most instalments the terms allow, and that less those withheld.
  limit: number | null
  allowed: number | null
  // The plan: its member, since when, its instalments and each, in cents.
  plan: string | null
  since: Day | null
  planned: number | null
  each: number | null
  // What each must be: what is owed divided by the instalments asked,
  // rounded up to the cent.
  share: number | null
  // The instalments the plan counts as withheld before it, and those
  // withheld.
  prior: number | null
  withheld: number
  actor: string | null
  today: Day
  // What its words name, which SQL alone reads, null in the preview: what
  // the terms in force allow, in the words of the rule they copy, quoted,
  // or by their id and limit where the reader may not read the rule.
  allows: string | null
}

const spread = 'account:capital:spread'

// Something owed on a subscription, which a spread needs: refused by the
// spread's handler before its payload is built, in the words `spreads`
// says.
export const unowed = rule<Planning>({
  on: spread,
  when: (s) => s.called.exists().and(s.unpaid.gt(0)),
  refuse: { reason: 'the member owes nothing on a subscription', fix: 'Spread only what a subscription still owes.' },
})

// In the order its guard tries them: the first that refuses says why,
// in the words its guard says, its reason and its fix, a `{field}` in
// them the value read (architecture/record-changes.md, "Conformance").
export const rules = [
  unowed,
  rule<Planning>({
    on: spread,
    when: (s) => s.limit.exists().and(s.instalments.le(s.allowed)),
    refuse: { reason: 'the member spreads their subscription over {instalments} instalments, {withheld} already withheld from their pay, more than the capital\'s terms allow: {allows}', fix: 'Spread it over fewer instalments.' },
  }),
  rule<Planning>({
    on: spread,
    when: (s) =>
      s.plan
        .exists()
        .and(s.since.eq(s.today))
        .and(s.instalments.exists().not().or(s.planned.eq(s.instalments).and(s.each.eq(s.share))))
        .and(s.prior.eq(s.withheld)),
    refuse: { reason: 'the member\'s plan of {instalments} instalments was not set by this write', fix: 'Set the plan: the instalments asked, each what is owed divided by them, rounded up to the cent.' },
  }),
  rule<Planning>({
    on: spread,
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: 'an associate spreads only their own subscription', fix: 'Spread your own.' },
  }),
]
