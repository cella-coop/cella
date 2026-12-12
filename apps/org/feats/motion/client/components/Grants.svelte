<script lang="ts">
  import { power, Section, Table, type Column } from '@cella/org-ui'
  import { tones } from '@cella/org-circle/models'
  import type { Held, Proposing } from '../../shared/models/circles.ts'
  import Put from './Put.svelte'

  // A circle's Settings tab's mandates: those standing or yet to be on
  // each of its roles, then on the circle itself, each by whom it is
  // granted to, its power, its cap, what it covers, the circle that issued
  // it and whether it stands, in the Mandates collection's words, each
  // opening its own page, whose Change… and Revoke… propose what becomes
  // of it; and Propose…, which grants one, changes one or revokes one by
  // motion.
  let { data, id }: { data: Proposing | null; id: string } = $props()

  const columns: Column<Held>[] = [
    { key: 'granteeName', label: 'Granted to', kind: 'title', value: (m) => (m.grantee === `circle:${data?.circle}` ? `${m.granteeName} itself` : m.granteeName) },
    { key: 'power', label: 'Power', value: (m) => power(m.power) },
    { key: 'cap', label: 'Cap', value: (m) => m.cap },
    { key: 'covers', label: 'Covers', value: (m) => m.covers },
    { key: 'issuerName', label: 'Issued by', value: (m) => m.issuerName },
    { key: 'state', label: 'State', kind: 'badge', value: (m) => m.state, tone: (m) => tones[m.state] },
  ]
</script>

{#snippet propose()}
  <Put {data} {id} />
{/snippet}

{#if data}
  <Section title="Mandates" count={data.mandates.length} actions={propose}>
    <Table {columns} rows={data.mandates} href={(m: Held) => `/mandates/${m.id}`} empty="No mandate granted to its roles or to it" />
  </Section>
{/if}
