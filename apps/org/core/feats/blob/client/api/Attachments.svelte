<script lang="ts">
  import { bytes, Section, Table, type Column } from '@cella/org-ui'
  import type { Attachment } from '../../shared/models/blob.ts'

  // A record's attachments, each by its name, type and size, opening its
  // bytes, or saying they were erased: core's attachments socket, which a
  // feat whose command attaches to its records mounts in their tabs.
  let { attachments, title = 'Attachments', empty = 'Nothing attached yet.' }: { attachments: Attachment[]; title?: string; empty?: string } =
    $props()

  const columns: Column<Attachment>[] = [
    { key: 'name', label: 'Name', value: (a) => (a.erased ? `${a.name}, erased` : a.name) },
    { key: 'type', label: 'Type', value: (a) => a.type },
    { key: 'size', label: 'Size', value: (a) => bytes(a.size) },
    { key: 'uploaded', label: 'Attached', kind: 'date', value: (a) => a.uploaded },
    { key: 'uploader', label: 'By', kind: 'person', value: (a) => a.uploader },
  ]
</script>

<Section {title} count={attachments.length}>
  <Table {columns} rows={attachments} href={(a: Attachment) => (a.erased ? undefined : `/attachments/${a.id}/content`)} {empty} />
</Section>
