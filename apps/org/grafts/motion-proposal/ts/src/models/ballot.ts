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

// A choice policy to copy, by its rule, and the motion that adopted it.
export interface Choosing {
  policy: string
  motion: string
}

export type Chose = Choosing

// The voting methods a circle's choices may take, by circle, its
// default first, as the New motion form offers them.
export type Methods = Record<string, { value: string; label: string }[]>

// A count's round, an option's value in it, and Schulze's pairwise table.
export interface Round {
  round: number
  option: string
  value: number
}

export interface Pair {
  a: string
  b: string
  n: number
}

// What a reader reads of a choice's count, null while sealed.
export interface Count {
  rounds: Round[]
  pairs: Pair[] | null
  chosen: string | null
  tied: string[] | null
  adopts: string | null
}

// A choice on its motion's page: its method and the mark its ballot
// gives, its options, the voice credits a quadratic one gives, the
// reader's latest ballot, whether they may cast one, and its count.
export interface Choice {
  method: string
  label: string
  mark: 'one' | 'approve' | 'score' | 'rank' | 'grade' | 'votes'
  options: { option: string; title: string }[]
  credits: number | null
  mine: Record<string, number> | null
  casts: boolean
  count: Count | null
}
