import { MoveState } from './MoveState.svelte.ts'
import { useDrag } from './useDrag.ts'
import { useWrites } from './useWrites.ts'

// A collection's moves of its cards between columns, by its page's write
// path, their outcomes said by the page's drag's live regions.
export function useMoves(): MoveState {
  return new MoveState(useWrites(), useDrag())
}
