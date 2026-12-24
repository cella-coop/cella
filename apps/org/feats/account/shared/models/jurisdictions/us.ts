// The United States': the members' capital under 3100, in the customary
// four-digit codes `transaction`'s data names (no law sets a chart); and
// California's ceiling on what the capital earns: its Cooperative
// Corporation Law caps a fiscal year's distributions at 15 % of the
// contributions to capital (Corporations Code § 12451), patronage
// distributions not among them (§ 12235). No federal law sets one for a
// coop that is not a farmers'.
import type { Levels } from '@cella/org-models'
import type { ChartJurisdiction } from '../jurisdiction.ts'

export default {
  US: {
    codes: {
      'paid-capital': '3100',
    },
  },
  'US-CA': {
    ceiling: {
      rate: '15',
      law: {
        title: 'California Corporations Code § 12451',
        url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CORP&sectionNum=12451',
      },
    },
  },
} satisfies Levels<'US', ChartJurisdiction>
