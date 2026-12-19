<script lang="ts">
  import { Pick, useIntend } from '@cella/org-ui'
  import type { Pot } from '../../shared/models/share.ts'

  // Who runs the project, its lead and its members, independent of who
  // edits it: both from active membership, the lead one of them or no
  // one, the members as many as join it, chosen in the popover of its
  // People property. Each choice writes all the project members, which replaces
  // the last, members comma-separated, and shows at once in the popover
  // and the property, by the page's `intends`.
  let { data }: { data: Pot; close: () => void } = $props()

  const intend = useIntend()
  const people = $derived(data.members.map((m) => ({ value: m.address, label: m.name, who: m.name })))
  // The project members its reader reads, by address: one they cannot
  // read, who is Restricted, they cannot pick, and the project members
  // written here leave out.
  const placed = $derived(data.placed.flatMap((m) => (m.address ? [m.address] : [])))

  const set = (lead: string, members: string[]) =>
    intend('place', [['lead', lead], ['members', members.join(',')]])
</script>

<Pick
  label="Lead"
  heading="Lead"
  options={people}
  value={data.lead?.address ?? ''}
  none="No one"
  stay
  onpick={(v) => set(String(v), placed)}
/>
<Pick
  label="Members"
  heading="Members"
  options={people}
  value={placed}
  multi
  onpick={(v) => set(data.lead?.address ?? '', [...v])}
/>
