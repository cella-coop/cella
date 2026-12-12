// fixture check, governance: a mock coop's motions decide what can be
// decided. An action names a kind a graft registers, and its arguments
// resolve: a policy has a kind and its wording; a member to admit is
// invited and subscribes shares, one to suspend or let go is a member; a
// seat names a circle and a member, a role's seat a circle; the links
// check a version to adopt and a distribution to approve. A motion's
// options are each one line, an option linking a document names a
// version the fixture holds, and an action an option names is the
// motion's; a ballot is on a motion of two or more options, ranking each
// and none of these once, from 1. Every
// invited member has taken up their invitation, with the first device it
// enrolled, without which their admission is refused, and only they have.

// The kinds the grafts register, and `policy` and `end`, which the motion
// feat registers itself.
const kinds = new Set(['admit', 'suspend', 'exit', 'seat', 'unseat', 'seat-role', 'unseat-role', 'adopt', 'distribution', 'policy', 'end'])

export function governance(read, fail) {
  const members = new Map((read('membership').member ?? []).map((m) => [m.address, m]))
  const circles = new Set((read('circle').circle ?? []).map((c) => c.id))
  const proposals = new Map((read('proposal').proposal ?? []).map((p) => [p.id, p]))
  const versions = new Set((read('document').document ?? []).flatMap((x) => (x.version ?? []).map((v) => v.id)))
  for (const d of read('motion').motion ?? []) {
    const offered = d.option ?? []
    for (const [i, o] of offered.entries()) {
      const where = `motion ${d.id}, option ${i + 1}`
      if (!o.text || /\n/.test(o.text)) {
        fail(`${where}: an option is one line of text`)
      }
      if (o.document && !versions.has(o.document)) {
        fail(`${where}: links ${o.document}, which is no version of a document in document.toml`)
      }
      for (const n of o.actions ?? []) {
        if (!(n > 0 && n <= (d.action ?? []).length) || offered.some((x, j) => j !== i && (x.actions ?? []).includes(n))) {
          fail(`${where}: names action ${n}, which is not the motion's or is another option's`)
        }
      }
    }
    if (offered.length > 1 && (d.action ?? []).some((_, n) => !offered.some((o) => (o.actions ?? []).includes(n + 1)))) {
      fail(`motion ${d.id}: offers ${offered.length} options, so each action names the option it belongs to`)
    }
    for (const v of d.vote ?? []) {
      if (!v.ballot) {
        continue
      }
      const want = [...offered.map((_, i) => String(i + 1)), 'none'].sort()
      const ranks = Object.values(v.ballot).sort((a, b) => a - b)
      if (offered.length < 2) {
        fail(`ballot of ${v.member} on ${d.id}: a ranked ballot weighs two or more options`)
      } else if (JSON.stringify(Object.keys(v.ballot).sort()) !== JSON.stringify(want) || ranks.some((r, i) => r !== i + 1)) {
        fail(`ballot of ${v.member} on ${d.id}: ranks every option and none of these once, from 1`)
      }
    }
    if (offered.length > 1 && (d.vote ?? []).some((v) => !v.ballot)) {
      fail(`motion ${d.id}: offers ${offered.length} options, so each stance on it is its ballot's`)
    }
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
      if (['seat', 'unseat', 'seat-role', 'unseat-role'].includes(m.kind) && !circles.has(a.circle)) {
        fail(`${where}: no circle ${a.circle}`)
      }
    }
  }
  // A proposal is its circle's, by authors the coop knows; no motion
  // weighs one, so none is adopted, and no motion of the fixture's names
  // one.
  const people = new Set((read('person').person ?? []).map((x) => x.address))
  for (const pr of proposals.values()) {
    if (!circles.has(pr.circle) || (pr.joint && !circles.has(pr.joint))) {
      fail(`proposal ${pr.id}: no circle ${circles.has(pr.circle) ? pr.joint : pr.circle}`)
    }
    for (const a of pr.author ?? []) {
      if (!people.has(a)) {
        fail(`proposal ${pr.id}: its author ${a} is no one the coop knows`)
      }
    }
    if (pr.state === 'adopted' || pr.motion) {
      fail(`proposal ${pr.id}: no motion weighs a proposal, so none is adopted or names one`)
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
