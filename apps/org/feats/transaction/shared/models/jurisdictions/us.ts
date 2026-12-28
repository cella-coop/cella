// The United States': no law sets a chart of accounts, so these are a
// small business's customary four-digit codes, assets in the 1000s,
// liabilities in the 2000s, the members' equity in the 3000s, revenue in
// the 4000s and expenses from the 6000s. The US levies no VAT: what a
// sale collects is sales tax, owed to the state, and what a purchase paid
// of it is a cost, unless the state refunds it.
// The members' patronage dividends are their work share, and their
// equity holds the capital, under 31. No state's or locality's code
// differs from the country's.
import type { Levels } from '@cella/org-models'
import type { JournalJurisdiction } from '../jurisdiction.ts'

export default {
  US: {
    codes: {
      bank: '1010',
      supplier: '2000',
      customer: '1200',
      sales: '4000',
      // Sales tax payable.
      'vat-collected': '2200',
      // Sales tax receivable, a refund the state owes.
      'vat-deductible': '1250',
      // A code the chart leaves free: the US files no VAT return, so no
      // return's clearing posts to it.
      'vat-due': '2210',
      staff: '2100',
      // Payroll taxes payable: the federal and state withholdings and
      // the employer's own.
      social: '2150',
      wages: '6000',
      'social-charges': '6100',
      result: '3900',
      // A reserve the state's law or the bylaws require.
      'legal-reserve': '3600',
      reserves: '3700',
      // Patronage dividends payable.
      'work-share': '2300',
      // Dividends on capital payable.
      'interest-due': '2310',
      capital: '31',
      'capital-unpaid': '3110',
      // Member subscriptions receivable.
      'capital-called': '1400',
      'capital-repayable': '2400',
      'member-current': '2500',
    },
  },
} satisfies Levels<'US', JournalJurisdiction>
