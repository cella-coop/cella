// France's: the plan comptable général's codes (ANC regulation 2014-03),
// those Lanterne posts to.
import type { Levels } from '@cella/org-models'
import type { JournalJurisdiction } from '../jurisdiction.ts'

export default {
  FR: {
    codes: {
      bank: '512',
      supplier: '401',
      customer: '411',
      sales: '706',
      'vat-collected': '44571',
      'vat-deductible': '44566',
      // TVA à décaisser.
      'vat-due': '44551',
      staff: '421',
      social: '431',
      wages: '641',
      'social-charges': '645',
      result: '120',
      'legal-reserve': '1061',
      reserves: '1068',
      'work-share': '424',
      'interest-due': '457',
      capital: '101',
      'capital-unpaid': '1012',
      'capital-called': '4562',
      'capital-repayable': '4567',
      'member-current': '455',
    },
  },
} satisfies Levels<'FR', JournalJurisdiction>
