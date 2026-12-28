// Spain's: the Plan General de Contabilidad's codes (Real Decreto
// 1514/2007). It gives the members' interest on capital and their
// cooperative return owed no account of their own, so they are two
// subaccounts of its 526, dividends payable.
import type { Levels } from '@cella/org-models'
import type { JournalJurisdiction } from '../jurisdiction.ts'

export default {
  ES: {
    codes: {
      bank: '572',
      supplier: '400',
      customer: '430',
      sales: '705',
      'vat-collected': '477',
      'vat-deductible': '472',
      // Hacienda Pública, acreedora por IVA.
      'vat-due': '4750',
      staff: '465',
      social: '476',
      wages: '640',
      'social-charges': '642',
      result: '129',
      'legal-reserve': '112',
      reserves: '113',
      'work-share': '5261',
      'interest-due': '5260',
      capital: '10',
      // Called and not yet paid, held apart from what the members owe of
      // it, 5580: the plan's 1030 is capital not yet called, a departure
      // its doc says.
      'capital-unpaid': '1030',
      'capital-called': '5580',
      'capital-repayable': '502',
      'member-current': '551',
    },
  },
} satisfies Levels<'ES', JournalJurisdiction>
