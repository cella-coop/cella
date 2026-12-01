// How long a picker's records stand once read, and once a read failed,
// before a picker asking reads them again.
export const fresh = 10_000
export const retry = 3_000

// A list's last read: when it ended and whether it read, or that it is
// being read.
export type Listed = { at: number; ok: boolean } | 'reading'

// Whether a picker asking at `now` reads its list, and how: `first`
// where it was never read, `again` where its last read is older than
// `fresh`, or than `retry` where it failed, so the read skips any cache
// and asks the server; none where it is being read or is fresh.
export function listing(last: Listed | undefined, now: number): 'first' | 'again' | null {
  if (last === undefined) {
    return 'first'
  }
  if (last === 'reading') {
    return null
  }
  return now - last.at > (last.ok ? fresh : retry) ? 'again' : null
}
