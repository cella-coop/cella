import { atomic, call, erasure, type Called, type Deps } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { Erase } from '../../shared/models/member.ts'

const op = 'membership:member:erase' satisfies keyof typeof actions

// One who has left erases their own personal data, every class, by their
// right, signing it themselves and citing no motion. The notary carries
// it out as the write settles: their name and contact details, the
// person's, are deleted from the vault and redacted; what the law keeps,
// payroll and books, is restricted until its clock runs out.
// `membership.erases` checks the member is the actor, whatever mandate
// grants the power, has left, and the erasure is whole; core's guard on
// the power judges whose record it is first, as the op registers it. A call of erasures stands or
// falls whole.
export async function erase(items: readonly Erase[], deps: Deps, o: { atomic?: boolean } = {}): Promise<Called<{ member: string }>> {
  return call(
    deps,
    op,
    atomic(actions[op], o.atomic),
    items.map((input) => ({
      op,
      request: input,
      state: async () => ({ member: input.member }),
      payload: (v: { member: string }) => ({ member: v.member, erasure: erasure(v.member) }),
    })),
  )
}
