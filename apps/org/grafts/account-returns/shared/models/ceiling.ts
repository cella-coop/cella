// A year's rate of interest and art. 14's ceiling beside it, as a
// distribution's page shows them: the rate the terms pay on the year, in
// percent, and the year of the assembly that approves it, the year after,
// with the ceiling there, exact and shown to the hundredth rounded down,
// or the first year of the TMO missing; the ceiling a law sets outright,
// as California's, at every assembly; neither in a jurisdiction whose
// data holds no TMO and no such law. Each figure is a decimal written as
// a string.
export type Ceiling = {
  year: number
  rate: string
  assembly: number
  ceiling: string | null
  shown: string | null
  missing: number | null
}
