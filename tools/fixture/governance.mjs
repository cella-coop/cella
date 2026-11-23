// fixture check, governance: a mock coop's motions decide what can be
// decided. An action names a kind a graft registers, and its arguments
// resolve: a policy has a kind and its wording; a member to admit is
// invited and subscribes shares, one to suspend or let go is a member; a
// seat names a circle and a member, a role's seat a circle; the links
// check a version to adopt and a distribution to approve. Every
// invited member has taken up their invitation, with the first device it
// enrolled, without which their admission is refused, and only they have.

// The kinds the grafts register, and `policy` and `end`, which the motion
// feat registers itself.
const kinds = new Set(['admit', 'suspend', 'exit', 'seat', 'unseat', 'seat-role', 'unseat-role', 'adopt', 'distribution', 'proposal', 'choice', 'policy', 'end'])

export function governance(read, fail) {
  const members = new Map((read('membership').member ?? []).map((m) => [m.address, m]))
  const circles = new Set((read('circle').circle ?? []).map((c) => c.id))
  const proposals = new Map((read('proposal').proposal ?? []).map((p) => [p.id, p]))
  // A proposal's revision, `p-3@2`, as a motion adopts one: one the
  // fixture's proposal holds.
  const revised = (ref) => {
    const [id, n] = String(ref ?? '').split('@')
    return Number(n) > 0 && Number(n) <= (proposals.get(id)?.revision ?? []).length
  }
  for (const d of read('motion').motion ?? []) {
    for (const m of d.action ?? []) {
      const where = `motion ${d.id}, action ${m.kind}`
      const a = m.args ?? {}
      if (!kinds.has(m.kind)) {
        fail(`${where}: no graft registers the kind ${m.kind}`)
      }
      if (['admit', 'suspend', 'exit', 'seat', 'unseat'].includes(m.kind) && !members.has(a.member)) {
        fail(`${where}: ${a.member} is no member`)
      }
      if (m.kind === 'admit' && (members.get(a.member)?.status !== 'invited' || !(a.shares > 0))) {
        fail(`${where}: admits someone invited, with shares`)
      }
      if (m.kind === 'policy' && (!['mandate', 'right', 'rule', 'procedure'].includes(a.kind) || !a.wording)) {
        fail(`${where}: a policy is a mandate, a right, a rule or a procedure, with its wording`)
      }
      if (m.kind === 'choice' && Object.keys(a).length) {
        fail(`${where}: a choice names no method, its circle's choice policy counts it`)
      }
      if (m.kind === 'proposal' && !revised(a.revision)) {
        fail(`${where}: ${a.revision} is no proposal's revision`)
      }
      if (['seat', 'unseat', 'seat-role', 'unseat-role'].includes(m.kind) && !circles.has(a.circle)) {
        fail(`${where}: no circle ${a.circle}`)
      }
    }
  }
  // A proposal is its circle's, by authors the coop knows; one adopted
  // names the closed motion that adopts it at the revision it names, or
  // the closed choice that weighs it at that revision; and
  // each a choice weighed is a revision the
  // proposal holds, on a choice there is.
  const people = new Set((read('person').person ?? []).map((x) => x.address))
  const motions = new Map((read('motion').motion ?? []).map((d) => [d.id, d]))
  const weighed = read('graft.motion-proposal').consideration ?? []
  const ballots = read('graft.motion-proposal').ballot ?? []
  for (const pr of proposals.values()) {
    if (!circles.has(pr.circle) || (pr.joint && !circles.has(pr.joint))) {
      fail(`proposal ${pr.id}: no circle ${circles.has(pr.circle) ? pr.joint : pr.circle}`)
    }
    for (const a of pr.author ?? []) {
      if (!people.has(a)) {
        fail(`proposal ${pr.id}: its author ${a} is no one the coop knows`)
      }
    }
    const adopts = (motions.get(pr.motion)?.action ?? []).some(
      (m) => (m.kind === 'proposal' && m.args?.revision === `${pr.id}@${pr.adopted}`)
        || (m.kind === 'choice' && weighed.some((c) => c.motion === pr.motion && c.proposal === pr.id && c.revision === pr.adopted)),
    )
    if ((pr.state === 'adopted') !== (!!pr.motion && adopts && !!motions.get(pr.motion)?.closed)) {
      fail(`proposal ${pr.id}: adopted exactly where a closed motion adopts it at the revision it names`)
    }
  }
  for (const c of weighed) {
    if (!motions.has(c.motion) || !revised(`${c.proposal}@${c.revision}`)) {
      fail(`consideration of ${c.proposal}@${c.revision}: no such motion or revision`)
    }
    if (!(motions.get(c.motion)?.action ?? []).some((m) => m.kind === 'choice')) {
      fail(`consideration of ${c.proposal}@${c.revision}: ${c.motion} is no choice, and a simple motion weighs the one proposal it adopts alone`)
    }
  }
  // A ballot is on a choice weighing two proposals or more, its member's
  // stance given on it, as its cast's reaction gives one; the seed holds
  // what a closed choice adopted to its count.
  for (const b of ballots) {
    const d = motions.get(b.motion)
    if (!(d?.action ?? []).some((m) => m.kind === 'choice') || weighed.filter((c) => c.motion === b.motion).length < 2) {
      fail(`ballot of ${b.member} on ${b.motion}: no choice weighing two proposals or more`)
    } else if (!(d.vote ?? []).some((v) => v.member === b.member)) {
      fail(`ballot of ${b.member} on ${b.motion}: its member gives no stance on it`)
    }
  }
  const carried = new Set()
  for (const i of read('membership').invitation ?? []) {
    if (members.get(i.member)?.status !== 'invited') {
      fail(`invitation of ${i.member}: taken up by no one invited`)
    }
    if (!i.label || !(i.accepted instanceof Date)) {
      fail(`invitation of ${i.member}: names its device and the day it was taken up`)
    }
    carried.add(i.member)
  }
  for (const m of members.values()) {
    if (m.status === 'invited' && !carried.has(m.address)) {
      fail(`member ${m.address}: invited, with no invitation taken up in membership.toml`)
    }
  }
}
