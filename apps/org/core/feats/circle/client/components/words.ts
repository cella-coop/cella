import type { Standing } from '../../shared/models/circle.ts'
import { cap, covers } from '../../shared/models/words.ts'

// A mandate's cap and what it covers in words are the circles' public
// models'.
export { cap, covers }

// How a link of a chain narrows the one above it, in words: a smaller
// cap, a narrower scope, a later start, an earlier end; none where it is
// as wide.
export function narrows(k: Standing, above: Standing): string[] {
  return [
    ...(cap(k) !== cap(above) ? ['smaller cap'] : []),
    ...(k.scope !== above.scope ? [`${covers(k)} alone`] : []),
    ...(k.from > above.from ? ['starts later'] : []),
    ...(k.until !== null && (above.until === null || k.until < above.until) ? ['ends sooner'] : []),
  ]
}
