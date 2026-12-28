// The accounts as the journal gives them for a period (index.md,
// "Accounts"): the profit and loss account over the period and the balance
// sheet at its end, each figure in the base's minor units, drawn from each
// code's movement and balance by the codes the jurisdiction data's
// `accounts` names. A pure function, which the pg driver's rows feed.
import type { AccountsCodes } from './jurisdiction.ts'

// A code as `transaction.accounts` reads it: its movement over the period
// and its balance at the period's end, each debit positive.
export type CodeRow = { account: string; moved: number; closing: number }

export type ProfitAndLoss = {
  turnover: number
  costOfSales: number
  grossProfit: number
  administrative: number
  operatingProfit: number
  interest: number
  profit: number
}

export type BalanceSheet = {
  fixed: number
  debtors: number
  cash: number
  current: number
  creditors: number
  netCurrent: number
  lessCurrent: number
  netAssets: number
  capital: number
  reserves: number
  retained: number
  equity: number
}

export type Accounts = {
  // The society's legal name, from its particulars.
  name: string
  // The base currency, the journal's.
  currency: string
  // The period's first and last days, ISO days.
  start: string
  end: string
  profitAndLoss: ProfitAndLoss
  balanceSheet: BalanceSheet
}

const claims = (prefixes: string[], code: string) => prefixes.some((p) => code.startsWith(p))

// The figures each code makes, gathered by the jurisdiction's codes: the
// profit and loss account from the movements, credit positive for the
// turnover and debit positive for the costs, and the balance sheet from
// the balances, debit positive for the assets and credit positive for the
// creditors and the equity. A code no figure claims is refused by name, and
// so is a balance sheet whose net assets are not its equity.
export function drawn(
  rows: CodeRow[],
  codes: AccountsCodes,
  of: { name: string; currency: string; start: string; end: string },
): Accounts {
  const placed = [codes.turnover, codes.costOfSales, codes.administrative, codes.interest, codes.fixed, codes.current, codes.creditors, codes.capital, codes.reserves, codes.retained].flat()
  const stray = rows.filter((r) => (r.moved !== 0 || r.closing !== 0) && !claims(placed, r.account)).map((r) => r.account)
  if (stray.length) {
    throw new Error(`the accounts place no ${stray.join(', ')}: give each code a figure in the accounts of transaction's jurisdiction data`)
  }
  const sum = (prefixes: string[], field: 'moved' | 'closing') => rows.filter((r) => claims(prefixes, r.account)).reduce((n, r) => n + r[field], 0)
  const turnover = 0 - sum(codes.turnover, 'moved')
  const costOfSales = sum(codes.costOfSales, 'moved')
  const administrative = sum(codes.administrative, 'moved')
  const interest = sum(codes.interest, 'moved')
  const grossProfit = turnover - costOfSales
  const operatingProfit = grossProfit - administrative
  const fixed = sum(codes.fixed, 'closing')
  const current = sum(codes.current, 'closing')
  const creditors = 0 - sum(codes.creditors, 'closing')
  const netCurrent = current - creditors
  const lessCurrent = fixed + netCurrent
  const capital = 0 - sum(codes.capital, 'closing')
  const reserves = 0 - sum(codes.reserves, 'closing')
  const retained = 0 - sum(codes.retained, 'closing')
  const equity = capital + reserves + retained
  if (lessCurrent !== equity) {
    throw new Error(`the balance sheet at ${of.end} does not balance: its net assets are ${lessCurrent} and its equity ${equity}, in minor units of ${of.currency}`)
  }
  return {
    ...of,
    profitAndLoss: { turnover, costOfSales, grossProfit, administrative, operatingProfit, interest, profit: operatingProfit - interest },
    balanceSheet: {
      fixed,
      debtors: sum(codes.debtors, 'closing'),
      cash: sum(codes.cash, 'closing'),
      current,
      creditors,
      netCurrent,
      lessCurrent,
      netAssets: lessCurrent,
      capital,
      reserves,
      retained,
      equity,
    },
  }
}
