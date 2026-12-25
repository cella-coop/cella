import { createContext } from 'svelte'
import { RecordState, type Read } from './RecordState.svelte.ts'
import { useWrites } from './useWrites.ts'

const [get, set, has] = createContext<RecordState>()

// The record a page shows, as its forms' writes intend it: the record
// route makes it, over the parts of the record it read, the owner's and
// each extension's, with their pages' `intends`, and how it reads the
// record again (`again`); and a `Form` under it posts a write its page
// predicts through it. A write a closed tab kept on a record and left in
// flight is posted again once the record's first read lands (`replays`).
export const useRecord = (read: () => Read[] | undefined, again: () => () => Promise<unknown>): RecordState => {
  const record = set(new RecordState(read, again))
  record.replays(useWrites())
  return record
}

// The record a component is drawn on, if any.
export const onRecord = (): RecordState | undefined => (has() ? get() : undefined)
