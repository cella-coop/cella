// A member's ballot on a choice among proposals: their mark for each
// option by its name, a proposal's id or `keep`, as its method takes it.
export interface Ballot {
  motion: string
  member: string
  marks: Record<string, number>
}

export interface Casted {
  receipt: number
}
