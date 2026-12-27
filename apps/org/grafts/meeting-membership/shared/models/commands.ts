import { confluent, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // attendance is a register per member, the last mark winning; fixed
  // once the meeting is held; each mark stands alone
  'meeting-membership:attendance:mark': confluent({ power: 'mark-attendance', atomic: false }),
  'meeting-membership:attendance:record': confluent({ power: 'keep-minutes', atomic: false }),
} satisfies Commands
