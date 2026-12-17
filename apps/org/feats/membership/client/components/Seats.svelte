<script lang="ts">
  import { base, power, Section, Table, type Column } from '@cella/org-ui'
  import type { Held, Seat } from '@cella/org-circle/models'

  // Where a member sits, and the powers their seats give them: what
  // `circle_person.may` checks a write against. A reader who reads no
  // seat, a non-member, finds both empty, saying so.
  let { data }: { data: { seats: Seat[]; held: Held[] }; id: string } = $props()

  const seats: Column<Seat>[] = [
    { key: 'circle', label: 'Circle', kind: 'title', value: (s) => s.circleName },
    { key: 'role', label: 'Role', value: (s) => s.roleName },
    { key: 'since', label: 'Since', kind: 'date', value: (s) => s.since },
    { key: 'until', label: 'Until', kind: 'date', value: (s) => s.until },
  ]
  const held: Column<Held>[] = [
    { key: 'power', label: 'Power', value: (h) => power(h.power) },
    { key: 'sentence', label: 'Policy', value: (h) => h.sentence },
    { key: 'limit', label: 'Limit', kind: 'money', currency: base, value: (h) => h.limit },
    { key: 'through', label: 'Through', value: (h) => `${h.role} in ${h.circleName}` },
  ]
</script>

<Section title="Seats" count={data.seats.length}>
  <Table columns={seats} rows={data.seats} href={(s: Seat) => `/circles/${s.circle}`} empty="No seat you may read" />
</Section>
<Section title="Powers held" count={data.held.length}>
  <Table columns={held} rows={data.held} empty="No mandate you may read" />
</Section>
