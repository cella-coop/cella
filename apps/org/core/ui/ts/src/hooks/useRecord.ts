import { createContext } from 'svelte'
import { RecordState, type Read } from './RecordState.svelte.ts'

const [get, set, has] = createContext<RecordState>()

// The record a page shows, as its forms' writes intend it: the record
// route makes it, over the parts of the record it read, the owner's and
// each extension's, with their pages' `intends`, and how it reads the
// record again (`again`); and a `Form` under it posts a write its page
// predicts through it.
export const useRecord = (read: () => Read[] | undefined, again: () => () => Promise<unknown>): RecordState => set(new RecordState(read, again))

// The record a component is drawn on, if any.
export const onRecord = (): RecordState | undefined => (has() ? get() : undefined)
