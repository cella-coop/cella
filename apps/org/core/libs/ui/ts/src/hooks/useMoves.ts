import { MoveState } from './MoveState.svelte.ts'
import { useDrag } from './useDrag.ts'
import { useWrites } from './useWrites.ts'

// A collection's moves of its cards between columns, by its page's write
// path, their outcomes said by the page's drag's live regions, each kept
// as it leaves by where the board is, `where`.
export function useMoves(where?: () => string): MoveState {
  return new MoveState(useWrites(), useDrag(), where)
}
