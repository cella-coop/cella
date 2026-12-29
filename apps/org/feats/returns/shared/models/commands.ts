import { confluent, ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // the work share rule a passed motion adopted copied into its terms,
  // once; terms adopted together bind together
  'returns:terms:adopt': ordered({ decide: 'majority', power: 'adopt-policy', atomic: true }),
  // finance drafts a year's split for the assembly to approve: a register,
  // the latest draft standing until it is approved; each year's draft of a
  // call stands alone, one approved since leaving the others drafted
  'returns:distribution:draft': confluent({ power: 'distribute-surplus', atomic: false }),
  // the assembly's motion approves a year's split, once its year is
  // closed, and its parts are made in that write; a call approved whole
  // or not
  'returns:distribution:approve': ordered({ decide: 'majority', power: 'approve-distribution', atomic: true }),
  // the approved split posted to the books, once; it follows the approval,
  // citing its motion; a call distributed whole or not
  'returns:distribution:distribute': ordered({ power: 'approve-distribution', atomic: true }),
  // what an associate's part buys in shares credited to their capital,
  // once; it follows the distribution, citing the motion that approved it;
  // each associate's part stands alone, one employed already leaving the
  // others credited
  'returns:part:employ': ordered({ power: 'approve-distribution', atomic: false }),
  // each save carries the whole merged snapshot, so the later receipt holds every edit before it;
  // one body per collection, so each needs its own verb: the entity plays no part in /api/<feat>/<verb>
  'returns:body:save-distribution': confluent({ power: 'discuss', atomic: true }),
  'returns:body:save-terms': confluent({ power: 'discuss', atomic: true }),
} satisfies Commands
