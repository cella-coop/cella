import { bounded, confluent, ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls"): months and a
// member's capital move in their order, all or nothing; a payment in and
// a spread are each their own.
export const actions = {
  // a member's draw on their own account, spending the draw limit granted
  // them in advance; beyond it, refused until the limit is raised
  'account:account:draw': bounded('limit', { power: 'draw-account', atomic: true }),
  // the capital rule a passed motion adopted copied into its terms, once
  'account:terms:adopt': ordered({ decide: 'majority', power: 'adopt-policy', atomic: true }),
  // the month after the latest the books hold, so entries dated in it
  // post; ordered against the next month's opening, which follows it
  'account:period:open': ordered({ power: 'close-period', atomic: true }),
  // nothing posts into a closed period
  'account:period:close': ordered({ power: 'close-period', atomic: true }),
  // money an associate pays in on their subscription, a deposit: entries
  // commute, and what is left to pay is the sum of them
  'account:capital:pay': confluent({ power: 'record-receipt', atomic: false }),
  // an associate spreads what they owe on their subscription over monthly
  // instalments from their pay: their own register, the latest standing
  'account:capital:spread': confluent({ power: 'spread-capital', atomic: false }),
  // a departed associate's capital repaid, instalment by instalment, each
  // once and in its turn
  'account:capital:repay': ordered({ power: 'repay-capital', atomic: true }),
  // a member admitted subscribes their shares, their capital account
  // opened and the shares called; carried by the motion that admits
  'account:capital:subscribe': ordered({ power: 'admit-member', atomic: true }),
  // a departed associate's capital moved to what is owed them and its
  // repayments drawn up; carried by the motion that excludes them
  'account:capital:withdraw': ordered({ power: 'exclude-member', atomic: true }),
  // a departed member's capital accounts frozen for good; carried by the
  // motion that excludes them
  'account:account:freeze': ordered({ power: 'exclude-member', atomic: true }),
  // the same freeze as the member's own, once they withdrew by their right
  'account:own:freeze': ordered({ power: 'withdraw-membership', atomic: true }),
  // the same withdrawal of capital as the associate's own, once they
  // withdrew by their right
  'account:own:withdraw': ordered({ power: 'withdraw-membership', atomic: true }),
  // each save carries the whole merged snapshot, so the later receipt holds every edit before it;
  // one body per collection, so each needs its own verb: the entity plays no part in /api/<feat>/<verb>
  'account:body:save-account': confluent({ power: 'discuss', atomic: true }),
  'account:body:save-period': confluent({ power: 'discuss', atomic: true }),
  'account:body:save-terms': confluent({ power: 'discuss', atomic: true }),
} satisfies Commands
