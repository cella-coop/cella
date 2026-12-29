// The chart's jurisdiction data (architecture/locales.md, "Account roles"): the
// code of each account the chart keeps by role, in the jurisdiction's
// chart, for the grafts that join it without the journal.
// `account.code(role)` reads it from the data the build wrote, and
// refuses a role it does not map. France's holds the TMO beside them, the
// rate art. 14's ceiling on the capital's interest is drawn from, and
// California's the ceiling its law sets outright.

// The roles the chart keeps an account for.
export const chartRoles = [
  // Members' capital, subscribed, called and paid: each member's capital
  // account is one under it.
  'paid-capital',
] as const

export type ChartRole = (typeof chartRoles)[number]

// Where a figure was published: who published it, the publication's
// title, its address and the day it appeared (`YYYY-MM-DD`).
export type Notice = {
  publisher: string
  title: string
  url: string
  published: string
}

// A rate as it was published, in percent, an exact decimal written as a
// string (`'3.525'`), and the notice that published it.
export type Published = {
  rate: string
  notice: Notice
}

// A civil year's TMO, the taux moyen de rendement des obligations des
// sociétés privées: the rate of its first half and of its second, each
// as the minister published it.
export type TmoYear = {
  first: Published
  second: Published
}

// A ceiling a law sets outright on what the capital earns in a year, in
// percent, an exact decimal written as a string (`'15'`), and the law
// that sets it, by its title and its address.
export type Statutory = {
  rate: string
  law: { title: string; url: string }
}

// A jurisdiction's data: each role's code in its chart, and, in France,
// the TMO by civil year (`'2025'`), each year once both its halves are
// published, or, where a law sets the ceiling outright, as California's
// does, that ceiling.
export type ChartJurisdiction = {
  codes: Record<ChartRole, string>
  tmo?: Record<string, TmoYear>
  ceiling?: Statutory
}
