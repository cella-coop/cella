import type { Tone } from '@cella/org-ui'

// What one line of an imported file came to: where it was read, what it
// is, the write it made and its outcome, with its log entry or why it was
// refused. `failed` is a line no write was made for.
export interface Line {
  line: number
  label: string
  op: string
  state: 'settled' | 'pending' | 'refused' | 'failed'
  entry?: number
  reason?: string
}

// A line's own outcome: settled positive, pending wants a look, refused
// negative, failed warning.
export const lineTone: Record<Line['state'], Tone> = { settled: 'positive', pending: 'accent', refused: 'negative', failed: 'warning' }

// Whether the run took effect: a dry run neutral, an import positive.
export const dryTone = (dry: boolean | 'dry run' | 'imported'): Tone => (dry === true || dry === 'dry run' ? 'neutral' : 'positive')

// Any line refused wants a look.
export const refusedTone = (refused: number): Tone => (refused ? 'negative' : 'neutral')

// A file imported, or tried in a dry run, and what its lines came to.
export interface Run {
  id: string
  kind: string
  name: string
  actor: string
  day: string
  dry: boolean
  settled: number
  refused: number
  lines: Line[]
}

// An import as the collection lists it: its run as its badge shows it.
export interface Listed extends Omit<Run, 'dry'> {
  dry: 'dry run' | 'imported'
}

// A run to record, as the root's import makes it.
export interface Recording {
  kind: string
  name: string
  dry: boolean
  lines: Line[]
}

export interface Recorded {
  run: string
  kind: string
  dry: boolean
  settled: number
  refused: number
  // The run's owning circle.
  circle: string
}

// A kind of file the coop imports, as the slices that read it name it.
export interface Kind {
  kind: string
  title: string
  formats: string
}
