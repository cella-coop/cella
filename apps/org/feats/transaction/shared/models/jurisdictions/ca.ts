// Canada's: no law sets a chart of accounts, so these are a small
// business's customary four-digit codes, as the United States' are,
// assets in the 1000s, liabilities in the 2000s, the members' equity in
// the 3000s, revenue in the 4000s and expenses from the 6000s. What a
// sale collects of the GST, or of the HST in its place, is owed to the
// federal government and what a purchase paid of it is an input tax
// credit it owes back, both on the GST/HST return: the VAT's roles. A
// province that stacks its own levy on the GST keeps it in accounts of
// its own, returned apart: Quebec's QST, payable and recovered as an
// input tax refund on Revenu Québec's return; and British Columbia's,
// Saskatchewan's and Manitoba's retail sales tax, payable, which no
// credit recovers, so what a purchase paid of it is its cost. The
// members' patronage refunds are their work share, and their equity
// holds the capital, under 31.
import type { Levels } from '@cella/org-models'
import type { JournalJurisdiction } from '../jurisdiction.ts'

export default {
  CA: {
    codes: {
      bank: '1010',
      supplier: '2000',
      customer: '1200',
      sales: '4000',
      // GST/HST payable.
      'vat-collected': '2200',
      // GST/HST input tax credits receivable.
      'vat-deductible': '1250',
      // Net tax a filed return leaves owed, or owed back.
      'vat-due': '2230',
      staff: '2100',
      // Payroll deductions payable: the source deductions and the
      // employer's own contributions.
      social: '2150',
      wages: '6000',
      'social-charges': '6100',
      result: '3900',
      // A reserve the province's act or the bylaws require.
      'legal-reserve': '3600',
      reserves: '3700',
      // Patronage refunds payable.
      'work-share': '2300',
      // Interest on shares payable.
      'interest-due': '2310',
      capital: '31',
      'capital-unpaid': '3110',
      // Member subscriptions receivable.
      'capital-called': '1400',
      'capital-repayable': '2400',
      'member-current': '2500',
    },
  },
  // QST payable, and QST input tax refunds receivable.
  'CA-QC': { taxes: { qst: { collected: '2210', deductible: '1260' } } },
  // PST payable, which no input credit recovers, and Manitoba's RST.
  'CA-BC': { taxes: { pst: { collected: '2220' } } },
  'CA-SK': { taxes: { pst: { collected: '2220' } } },
  'CA-MB': { taxes: { pst: { collected: '2220' } } },
} satisfies Levels<'CA', JournalJurisdiction>
