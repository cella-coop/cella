import type { Analytics, Head } from '@cella/org-analytics'
import { ordered, type Custom, type Saved } from '../../../shared/models/report.ts'

// A custom report run as its definition says, and its chart's bars: one
// for each row, labelled by the field it runs over and as long as the
// measure or field it measures. Its columns come in the order its
// definition names, whatever order the port ran them in.
export async function custom(port: Analytics, definition: Saved): Promise<{ head: Head; custom: Custom }> {
  const { chart, columns: _, ...report } = definition
  const ran = await port.run(report)
  const order = ordered(definition)
  const at = (name: string) => order.indexOf(name) + 1 || order.length + 1
  const result = { ...ran, columns: ran.columns.toSorted((a, b) => at(a.name) - at(b.name)) }
  const bars = chart ? result.rows.map((r) => ({ label: String(r[chart.by] ?? '—'), value: Number(r[chart.value] ?? 0) })) : []
  return { head: result.head, custom: { result, bars } }
}
