// The journal's jurisdiction data (architecture.md, "Account roles"): the
// code each account role posts to in the jurisdiction's chart. A posting
// names a role, never a code; `transaction.code(role)` reads the code
// from the data the build wrote, and refuses a role it does not map.

// The roles an entry posts to, each the account a posting means.
export const roles = [
  // The bank, where money comes in and goes out.
  'bank',
  // What the coop owes its suppliers.
  'supplier',
  // What its customers owe it.
  'customer',
  // What it earns by its services.
  'sales',
  // The VAT it charges on its sales, owed to the state.
  'vat-collected',
  // The VAT it paid on its purchases, owed back by the state.
  'vat-deductible',
  // What it owes its staff: pay, and the expenses they paid.
  'staff',
  // What it owes the social security bodies.
  'social',
  // Its staff's gross pay, an expense.
  'wages',
  // The employer's social contributions, an expense.
  'social-charges',
  // The year's result, a surplus.
  'result',
  // The legal reserve.
  'legal-reserve',
  // The other reserves, the development fund among them.
  'reserves',
  // The work share owed to the staff of a year's surplus.
  'work-share',
  // Interest on capital owed to the members.
  'interest-due',
  // Share capital: every capital account's code begins with it.
  'capital',
  // Capital subscribed and called, not yet paid.
  'capital-unpaid',
  // What the members owe of the capital called.
  'capital-called',
  // What the coop owes a departed member of their capital.
  'capital-repayable',
  // Members' current accounts, a member's draws.
  'member-current',
] as const

export type Role = (typeof roles)[number]

// A jurisdiction's data: each role's code in its chart.
export type JournalJurisdiction = {
  codes: Record<Role, string>
}
