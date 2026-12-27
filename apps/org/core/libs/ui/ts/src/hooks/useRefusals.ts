import { createContext } from 'svelte'
import { onRecord } from './useRecord.ts'

const [get, set, has] = createContext<{ refused: () => Record<string, string>; foreseen: () => Record<string, string> }>()

// Why the reader may not make each write of the page, by the write's
// name, as the server judged them before they are made: a record's page
// names them (`Detail`), and a form that is its one button asks for its
// own, drawn unavailable with the reason as its tooltip. `refused` are
// the writes whose power the reader lacks; `foreseen`, the verdicts whose
// own guards refuse them on the record as read (architecture/code.md,
// "Immediate intent").
export function judging(refused: () => Record<string, string>, foreseen: () => Record<string, string> = () => ({})) {
  set({ refused, foreseen })
}

// Why the reader may not make a write of the page, or nothing, where it
// may or no page judged it. A verdict's own guards judged the record as
// read, so what they found holds only while the page draws it so: a write
// on the record under way, or the record it left not yet read again,
// sets it aside, and the notary judges the verdict as it is made.
export function useRefusals(): (write: string) => string | undefined {
  const judged = has() ? get() : { refused: () => ({}) as Record<string, string>, foreseen: () => ({}) as Record<string, string> }
  const record = onRecord()
  return (write) => judged.refused()[write] ?? (record && !record.asRead() ? undefined : judged.foreseen()[write])
}
