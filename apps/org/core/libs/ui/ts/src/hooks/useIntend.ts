import { onRecord } from './useRecord.ts'
import { useWrites } from './useWrites.ts'
import type { Fields } from './RecordState.svelte.ts'
import type { Answer } from '../post.ts'

// A write a block posts by its own script, not by a `Form`, as a
// popover's picks are, posted as a form's is: where the record it is
// drawn on predicts it, its result shown at once through `intend`, one
// write per part at a time; otherwise sent behind the record's predicted
// writes under way (`after`), shown once it settles. Its fields are what
// a form would submit, by the names its slice's command reads them by.
export function useIntend(): (write: string, fields: [string, string][]) => Promise<Answer> {
  const writes = useWrites()
  const record = onRecord()
  return async (write, fields) => {
    // Pinned to the record it was made on, however long it waits.
    const route = writes.route.pin()
    const posting = () => writes.send(write, fields, undefined, undefined, route)
    const predicted = record?.intends(write, writes.actor, named(fields))
    if (predicted) {
      const { answer } = await writes.intend(predicted.intent, predicted.value, predicted.posting(posting))
      await predicted.finish(answer)
      return answer
    }
    const behind = record?.after(write)
    const answer = await writes.shown(behind ? behind.posting(posting)() : posting())
    await behind?.finish(answer)
    return answer
  }
}

// The fields a write sends, by name: a name given once its text, one
// given several times its texts in order, as a form's are read.
const named = (fields: [string, string][]): Fields => {
  const out: Fields = {}
  for (const [name, text] of fields) {
    const had = out[name]
    out[name] = had === undefined ? text : [...(Array.isArray(had) ? had : [had]), text]
  }
  return out
}
