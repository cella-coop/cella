// The United Kingdom's: no chart is prescribed by law, so these are a
// four-digit nominal ledger of cella's own, in the ranges UK bookkeeping
// keeps (1 assets, 2 liabilities, 3 capital and reserves, 4 income,
// 5 to 9 costs: 5 purchases, 6 overheads, 7 staff costs, 8 depreciation
// and 9 finance costs). A society holds no legal reserve the law
// requires, so `legal-reserve` is its general reserve. Its VAT return,
// filed through HMRC's Making Tax Digital API, sums income into its sales
// and purchases and overheads into its purchases; staff, depreciation and
// finance costs bear no VAT; a filed return's clearing posts to
// `vat-due`, 2202, which the return leaves out. Its accounts, exported as iXBRL, gather
// fixed assets under 10, debtors under 11 and cash under 12, the building
// lane's coinage within the assets' range.
import type { Levels } from '@cella/org-models'
import type { JournalJurisdiction } from '../jurisdiction.ts'

export default {
  GB: {
    codes: {
      bank: '1200',
      supplier: '2100',
      customer: '1100',
      sales: '4000',
      'vat-collected': '2200',
      'vat-deductible': '2201',
      'vat-due': '2202',
      staff: '2220',
      social: '2210',
      wages: '7000',
      'social-charges': '7010',
      result: '3200',
      'legal-reserve': '3100',
      reserves: '3110',
      'work-share': '2310',
      'interest-due': '2300',
      capital: '30',
      'capital-unpaid': '3010',
      'capital-called': '1150',
      'capital-repayable': '2320',
      'member-current': '1170',
    },
    vatReturn: {
      outputs: ['4'],
      inputs: ['5', '6'],
    },
    accounts: {
      turnover: ['4'],
      costOfSales: ['5'],
      administrative: ['6', '7', '8'],
      interest: ['9'],
      fixed: ['10'],
      debtors: ['11'],
      cash: ['12'],
      current: ['11', '12', '13', '14', '15', '16', '17', '18', '19'],
      creditors: ['2'],
      capital: ['30'],
      reserves: ['31'],
      retained: ['32', '4', '5', '6', '7', '8', '9'],
    },
  },
} satisfies Levels<'GB', JournalJurisdiction>
