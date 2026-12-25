<script lang="ts">
  import { Section, Table, type Column } from '@cella/org-ui'
  import type { Detail, Role } from '../../shared/models/circle.ts'

  // A circle's roles, each with its duty and the circle it is of; the
  // mandates granted to them are its Settings tab's, where a motion grants,
  // changes and revokes them.
  let { data }: { data: Detail; id: string } = $props()

  const roles: Column<Role>[] = [
    { key: 'name', label: 'Role', kind: 'title', value: (r) => r.name },
    { key: 'duty', label: 'Duty', value: (r) => r.duty },
    { key: 'circle', label: 'Of', value: (r) => (r.circle === '*' ? 'every working circle' : data.name) },
  ]
</script>

<Section title="Roles" count={data.roles.length}>
  <Table columns={roles} rows={data.roles} />
</Section>
