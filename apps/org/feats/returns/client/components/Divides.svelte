<script lang="ts">
  import { date, icons, Panel, Prose } from '@cella/org-ui'
  import { adoptedTone, type Terms } from '../../shared/models/terms.ts'

  // How the terms divide the work share, what of a worker's part buys
  // shares, and the most interest capital earns, said as the statutes
  // say them, adopted or still drafted: the overview's panel.
  let { data }: { data: Terms; id: string } = $props()

  const parts = $derived(
    (
      [
        [data.salary, 'by pay'],
        [data.hours, 'by time worked'],
        [data.equal, 'in equal parts'],
      ] as [number, string][]
    )
      .filter(([n]) => n > 0)
      .map(([n, by]) => `${n} % ${by}`)
      .join(', '),
  )

  // A rule that marks no `returns_interest` leaves `interest` at 0: the
  // capital's own terms (`account`) hold the rate then, not this one, so
  // the clause says that instead of affirming a 0 % cap.
  const interest = $derived(data.interest > 0 ? `Capital earns at most ${data.interest} % interest.` : `The capital's own terms hold the rate of interest it earns.`)
</script>

<Panel
  title="Clauses"
  icon={icons.SealCheck}
  status={{ label: data.adopted ? 'adopted' : 'drafted', tone: adoptedTone(data.adopted) }}
  meta={data.adopted ? date(data.adopted) : null}
>
  <Prose
    text={`The work share divides ${parts || 'by no basis'}. ${data.capital} % of a worker's part is employed in shares. ${interest}`}
  />
</Panel>
