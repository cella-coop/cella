import { confluent, ordered, type Commands } from '@cella/org-commands'

// A mandate has no action of its own: it is granted and revoked as its
// policy is adopted and ended, the motion feat's actions, which the motion
// feat extends with core's `granting` and `revoking`. Creating a circle
// places it nowhere: circles never nest.
//
// Every command declares whether a call of several items stands or falls
// together (architecture/record-changes.md, "Plural calls"): an arrangement replaces the
// whole layout and what a motion carries stands together, a circle's, a
// role's and a seat's commands among it, all or nothing; a row set at
// once is its caller's choice; an icon and a view are each their own.
export const actions = {
  // a new circle, by the motion it cites, holding the default bundle from
  // that day; ordered, since the same motion's later actions seat people in it
  'circle:circle:create': ordered({ power: 'create-circle', atomic: true }),
  // the root, the one assembly, and its founders' seats, the founding's
  // part of circle's: the log's first entry, before any policy grants a
  // power, all or nothing as the founding is
  'circle:circle:found': ordered({ check: 'first', atomic: true }),
  // a circle's name, purpose or procedure, by the motion it cites;
  // ordered, since the procedure it sets decides the motions put to the
  // circle after it
  'circle:circle:amend': ordered({ power: 'amend-circle', atomic: true }),
  // the coop's layout of features, at its root, by the motion it cites,
  // of a circle holding `arrange-features` over the root; ordered, as
  // what a motion carries is, and since it replaces the whole layout
  'circle:circle:arrange': ordered({ power: 'arrange-features', atomic: true }),
  // the coop's layout of features, at once, by whoever holds
  // `arrange-features` over the root by a seat; ordered, since it replaces
  // the whole layout from the one its entry says it was, so two saves at
  // once do not commute
  'circle:feature:arrange': ordered({ power: 'arrange-features', atomic: true }),
  // a group of the layout a circle shows or not, by the motion it cites;
  // ordered on its one row: its entry says what the row was, since two
  // opposite writes of one row do not commute, nor does a row set before
  // an arrangement drops its group and after; never over the whole listing
  'circle:circle:show': ordered({ power: 'arrange-features', atomic: true }),
  // a menu item a circle hides or not, by the motion it cites; ordered on
  // its one row, as a group's is
  'circle:circle:hide-item': ordered({ power: 'arrange-features', atomic: true }),
  // a group a circle shows or not, at once by whoever holds
  // `arrange-features` over it by a seat; ordered on its one row
  'circle:group:show': ordered({ power: 'arrange-features', atomic: 'caller' }),
  // a menu item a circle hides or not, at once by whoever holds
  // `arrange-features` over it by a seat; ordered on its one row
  'circle:item:hide': ordered({ power: 'arrange-features', atomic: 'caller' }),
  // a feature a circle enables or not, its own setting apart from what it
  // shows, by the motion it cites; ordered on its one row, as a group's is
  'circle:circle:enable': ordered({ power: 'arrange-features', atomic: true }),
  // a feature a circle enables or not, at once by whoever holds
  // `arrange-features` over it by a seat; ordered on its one row
  'circle:feature:enable': ordered({ power: 'arrange-features', atomic: 'caller' }),
  // feats, or whole categories, the coop installs, by the motion it cites;
  // ordered, since an install changes what every later write of the
  // layout judges installed
  'circle:circle:install': ordered({ power: 'install-feats', atomic: true }),
  // feats, or whole categories, the coop retires, and the grafts that
  // retire with them, by the motion it cites; ordered, as an install is
  'circle:circle:retire': ordered({ power: 'install-feats', atomic: true }),
  // a new role in a circle, or a `*` role every working circle has, by the
  // motion it cites; ordered, since the same motion's later actions seat
  // people in it
  'circle:role:make': ordered({ power: 'amend-circle', atomic: true }),
  // a role's name, duty or cap, by the motion it cites; ordered, since a
  // cap counts the seats on the day
  'circle:role:amend': ordered({ power: 'amend-circle', atomic: true }),
  // who holds which role; a seat is given by the motion it cites, such
  // as the admission that seats a new member in the assembly
  'circle:seat:add': ordered({ power: 'seat-member', atomic: true }),
  // who holds which role; a seat is ended by the motion it cites
  'circle:seat:remove': ordered({ power: 'seat-member', atomic: true }),
  // where a role's holders sit: a role made a member of another circle
  // by the motion it cites, so whoever holds it sits there
  'circle:role:seat': ordered({ power: 'seat-member', atomic: true }),
  // a role's seat in another circle, ended by the motion it cites; every
  // tenure of the role stands
  'circle:role:unseat': ordered({ power: 'seat-member', atomic: true }),
  // a cosmetic setting, apart from what it arranges; at once by a holder
  // of `arrange-features` over the circle, the last writer wins
  'circle:circle:icon': confluent({ power: 'arrange-features', atomic: false }),
  // a view of a collection the circle keeps, or publishes to the coop, at
  // once by a holder of `arrange-features` over it; confluent, since a
  // save adds a view of its own id and never changes another
  'circle:view:save': confluent({ power: 'arrange-features', atomic: false }),
} satisfies Commands
