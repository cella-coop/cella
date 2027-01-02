// What a member's or a circle's page proposes: a membership admitted,
// suspended, reinstated or excluded, or a seat given or ended, each an action of the
// graft that carries it out.
export type Asked = 'admit' | 'suspend' | 'reinstate' | 'exclude' | 'seat' | 'unseat'

export interface Asking {
  kind: Asked
  args: Record<string, string | number>
  deadline: string
  body: string
}

// The circle a proposal goes to.
export interface Decider {
  id: string
  name: string
  procedure: string
}

// On a member's page: what may be proposed of their membership, as it
// stands, and the open motions about them. On one's own page, with no
// membership or only invited, whether one may apply: one holding
// apply-membership over their own record (`eligible`) who has
// not, the motion's deadline starting two weeks on.
export interface Standing {
  member: string
  status: 'invited' | 'active' | 'suspended' | 'exited' | null
  applied: string | null
  own: boolean
  eligible: boolean
  until: string
  decider: Decider
  open: { motion: string; title: string; deadline: string }[]
}

// On a circle's page: whom a motion may seat in it and in which role,
// the seats held that one may end, and the circle that decides.
export interface Appointing {
  circle: string
  decider: Decider
  members: { id: string; name: string }[]
  roles: { id: string; name: string }[]
  seats: { id: string; label: string; member: string; role: string | null }[]
}

// An employee's application to join, by their own right: the shares they
// pledge, and the deadline and the reasons of the motion it puts to the
// assembly.
export interface Applying {
  member: string
  shares: number
  deadline: string
  body: string
}

// On a circle's Settings tab: its name, purpose and procedure in force,
// the procedures in force it may take, the circle that decides its
// amendment and the deadline asked, two weeks on, why no write of the
// reader's changes them or makes a role, the roles below them, and the
// name of the circle that arranges its features.
export interface Amending {
  circle: string
  name: string
  purpose: string
  procedure: string
  procedures: { value: string; label: string }[]
  decider: { circle: string; name: string; deadline: string }
  refused: string
  making: string
  roles: Duty[]
  arranger: string
}

// A role on a circle's Settings tab: its circle, `*` for every working
// circle, its name, duty and cap, none an empty one; the circle that
// decides its amendment, and why no write of the reader's changes it.
export interface Duty {
  role: string
  circle: string
  name: string
  duty: string
  holders: string
  decider: { circle: string; name: string; deadline: string }
  refused: string
}

// A circle's page as the graft reads it: whom a motion may seat there,
// and its terms as its Settings tab shows them.
export interface OnCircle extends Appointing {
  amending: Amending
}

// The org's particulars, as core's row keeps them, in the order the
// Organization page shows them and the founding words them.
export const particulars = ['name', 'legal_name', 'form', 'capital', 'seat', 'siren', 'rcs', 'vat', 'qst'] as const
export type Particular = (typeof particulars)[number]
// The logo rides beside them, an SVG no field of the page types: a
// motion changing another particular adopts it again as it stands.
export type Particulars = Record<Particular, string | null> & { policy: string; logo: string | null }

// Settings' Organization page: the particulars in force, if a rule
// stands, and the procedure protecting it; the assembly, which alone
// adopts them, and the deadline asked, two weeks on; why no write of the
// reader's changes them; the scope's address and timezone, which a host
// sets; and the province its jurisdiction record names, if any, where a
// particular only its province asks, Quebec's QST number, is offered.
export interface Organization {
  particulars: Particulars | null
  subdivision: string | null
  protected: string | null
  decider: { circle: string; name: string; deadline: string } | null
  refused: string
  scope: string | null
  timezone: string | null
}

// A circle's features page in Settings: whether it is the root, whose
// page arranges the org's layout; its features in force, spelt as one
// listing (`circle.features`), the root's the whole layout; every feature
// the org installed, by its schema; the layout's groups, each by its id
// and name with its features in order, and the ids of those the circle
// shows and the features it hides; every feature a circle enables or
// not (`circle.judged`), and those this one enables, its own setting
// apart from what it shows; whether the reader changes them at
// once, the circle whose motion changes them otherwise, and why no write
// of the reader's changes them.
export interface Featuring {
  circle: string
  name: string
  root: boolean
  features: string
  installed: string[]
  groups: { id: string; name: string; features: string[] }[]
  shown: string[]
  hidden: string[]
  judged: string[]
  enabled: string[]
  may: boolean
  decider: { circle: string; name: string; deadline: string }
  refused: string
}

// A circle's rules page in Settings: each setting core circle registers,
// `on` or `off`, with the value in force for the circle, the rule that
// set it and who did, the circle, the assembly or neither, the default;
// the circle that decides a rule changing it and the deadline asked; and
// why no write of the reader's changes one.
export interface Ruling {
  circle: string
  name: string
  assembly: boolean
  settings: { name: string; value: 'on' | 'off'; policy: string | null; set_by: 'circle' | 'assembly' | 'default'; default: 'on' | 'off' }[]
  decider: { circle: string; name: string; deadline: string }
  refused: string
}
