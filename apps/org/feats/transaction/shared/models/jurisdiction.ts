// The journal's jurisdiction data (architecture/locales.md, "Account roles"): the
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
  // The VAT it charges on its sales, owed to the state: its
  // jurisdiction's first levy's, `vat`.
  'vat-collected',
  // The VAT it paid on its purchases, owed back by the state.
  'vat-deductible',
  // The VAT a filed return leaves owed to the state, or owed back by it:
  // a return's clearing moves vat-collected and vat-deductible into it,
  // and its payment or repayment moves it against the bank.
  'vat-due',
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

// Which codes a VAT return's boxes of value sum, by the codes' first
// digits (index.md, "VAT return"): `outputs` the income whose credits are
// its sales, `inputs` the purchases and overheads whose debits are its
// purchases. A jurisdiction that files no VAT return from the journal
// holds none.
export type VatReturnCodes = {
  outputs: string[]
  inputs: string[]
}

// Which codes each figure of the accounts gathers, by the codes' first
// digits (index.md, "Accounts"): the profit and loss account's over a
// period, the balance sheet's at its end. `retained` gathers the profit
// and loss account, the period's income and costs not yet carried to it
// among them. A jurisdiction that draws no accounts from the journal
// holds none.
export type AccountsCodes = {
  turnover: string[]
  costOfSales: string[]
  administrative: string[]
  interest: string[]
  fixed: string[]
  debtors: string[]
  cash: string[]
  current: string[]
  creditors: string[]
  capital: string[]
  reserves: string[]
  retained: string[]
}

// The accounts of a levy the jurisdiction stacks on its VAT (`qst`, `pst`,
// the VAT library's `Levy`): what a sale collects of it, owed to its
// government, and what a purchase paid of it, owed back, which a levy no
// credit recovers names none of, so what a purchase paid of it is its
// cost.
export type LevyAccounts = {
  collected: string
  deductible?: string
}

// A jurisdiction's data: each role's code in its chart; each levy it
// stacks on its VAT, by its key, with its accounts, the VAT's own, its
// first levy's, `vat`, being the roles `vat-collected` and
// `vat-deductible`; the codes its VAT return sums where it files one from
// the journal; and the codes its accounts gather where it draws them from
// the journal.
export type JournalJurisdiction = {
  codes: Record<Role, string>
  taxes?: Record<string, LevyAccounts>
  vatReturn?: VatReturnCodes
  accounts?: AccountsCodes
}
