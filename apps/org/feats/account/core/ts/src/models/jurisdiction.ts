// The chart's jurisdiction data (architecture.md, "Account roles"): the
// code of each account the chart keeps by role, in the jurisdiction's
// chart, for the grafts that join it without the journal.
// `account.code(role)` reads it from the data the build wrote, and
// refuses a role it does not map.

// The roles the chart keeps an account for.
export const chartRoles = [
  // Members' capital, subscribed, called and paid: each member's capital
  // account is one under it.
  'paid-capital',
] as const

export type ChartRole = (typeof chartRoles)[number]

// A jurisdiction's data: each role's code in its chart.
export type ChartJurisdiction = {
  codes: Record<ChartRole, string>
}
