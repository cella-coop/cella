// France's: the plan comptable général's codes (ANC regulation 2014-03),
// those Lanterne keeps; and the TMO of each civil year, its two halves'
// rates as the minister for the economy published them in the Journal
// officiel, each citing its notice (loi n° 47-1775, art. 14). A year is
// added once its second half is published, each January or February.
import type { Levels } from '@cella/org-models'
import type { ChartJurisdiction } from '../jurisdiction.ts'

export default {
  FR: {
    codes: {
      'paid-capital': '1013',
    },
    tmo: {
      '2023': {
        first: {
          rate: '3.14',
          notice: {
            publisher: "Ministre de l'économie, Journal officiel de la République française",
            title: 'Avis relatif à la fixation du taux moyen de rendement des obligations des sociétés privées (TMO), JORF n° 0171 du 26 juillet 2023, texte n° 123, NOR ECOT2320989V',
            url: 'https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000047883171',
            published: '2023-07-26',
          },
        },
        second: {
          rate: '3.37',
          notice: {
            publisher: "Ministre de l'économie, Journal officiel de la République française",
            title: 'Avis relatif à la fixation du taux moyen de rendement des obligations des sociétés privées (TMO), JORF n° 0037 du 14 février 2024, texte n° 105, NOR ECOT2404052V',
            url: 'https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000049137185',
            published: '2024-02-14',
          },
        },
      },
      '2024': {
        first: {
          rate: '3.18',
          notice: {
            publisher: "Ministre de l'économie, Journal officiel de la République française",
            title: 'Avis relatif à la fixation du taux moyen de rendement des obligations des sociétés privées, JORF n° 0039 du 15 février 2025, NOR ECOT2504096V',
            url: 'https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000051170715',
            published: '2025-02-15',
          },
        },
        second: {
          rate: '3.26',
          notice: {
            publisher: "Ministre de l'économie, Journal officiel de la République française",
            title: 'Avis relatif à la fixation du taux moyen de rendement des obligations des sociétés privées, JORF n° 0039 du 15 février 2025, NOR ECOT2504096V',
            url: 'https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000051170715',
            published: '2025-02-15',
          },
        },
      },
      '2025': {
        first: {
          rate: '3.525',
          notice: {
            publisher: "Ministre de l'économie, Journal officiel de la République française",
            title: 'Avis relatif à la fixation du taux moyen de rendement des obligations des sociétés privées, JORF n° 0169 du 23 juillet 2025, texte n° 103, NOR ECOT2519089V',
            url: 'https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000051942866',
            published: '2025-07-23',
          },
        },
        second: {
          rate: '3.705',
          notice: {
            publisher: "Ministre de l'économie, Journal officiel de la République française",
            title: 'Avis relatif à la fixation du taux moyen de rendement des obligations des sociétés privées, JORF n° 0015 du 18 janvier 2026',
            url: 'https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000053381123',
            published: '2026-01-18',
          },
        },
      },
    },
  },
} satisfies Levels<'FR', ChartJurisdiction>
