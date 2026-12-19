import { confluent, ordered, type Commands } from '@cella/org-commands'

export const actions = {
  // a fact, numbered by the server until rung 2 gives devices ids of their own
  'proposal:proposal:draft': confluent({ power: 'discuss' }),
  // a revision is the saved text frozen; two revisions are two numbers, each the next
  'proposal:proposal:revise': confluent({ power: 'discuss' }),
  // opens a draft once; a second publish finds it open and is refused
  'proposal:proposal:publish': confluent({ power: 'discuss' }),
  // ends it once; a withdrawn proposal stays withdrawn
  'proposal:proposal:withdraw': confluent({ power: 'discuss' }),
  // authors are a set: adding one twice is refused
  'proposal:author:add': confluent({ power: 'discuss' }),
  // binds from its verdict, citing the motion that passed; refused once the
  // proposal is adopted or withdrawn
  'proposal:proposal:adopt': ordered({ power: 'adopt-proposal' }),
  // each save carries the whole merged snapshot, so the later receipt holds every edit before it
  'proposal:body:save': confluent({ power: 'discuss' }),
  // a fact: comments are appended, each numbered by receipt
  'proposal:comment:post': confluent({ power: 'discuss' }),
  // resolving a root or reopening it is a register: the last writer wins
  'proposal:comment:resolve': confluent({ power: 'discuss' }),
  // a toggle: one reaction per comment, person and emoji, the last writer wins
  'proposal:comment:react': confluent({ power: 'discuss' }),
} satisfies Commands
