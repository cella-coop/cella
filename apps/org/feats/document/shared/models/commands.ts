import { confluent, ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // a fact; a document's id is its slug, and a taken one is refused; each
  // item of a call stands alone
  'document:document:create': confluent({ power: 'edit-document', atomic: false }),
  // Loro merges them; a call's updates are one sequence, each built on
  // the draft the one before left, so it stands or falls whole
  'document:document:edit': confluent({ power: 'edit-document', atomic: true }),
  // a version is the text at a frontier; two saves are two versions; each
  // item alone
  'document:document:version': confluent({ power: 'edit-document', atomic: false }),
  // anchored to the text, needs no notary; each item alone
  'document:document:comment': confluent({ power: 'edit-document', atomic: false }),
  // names the adopted version it replaces, not the draft it saw;
  // refused only if that adopted version moved on; the versions a call
  // makes binding stand together
  'document:document:adopt': ordered({ base: 'adopted', power: 'adopt-document', atomic: true }),
  // a generated document's next version, adopted as adopt does: names the
  // adopted version it replaces, and cites the motion that changed its
  // circle's policies; a call stands or falls whole
  'document:document:generate': ordered({ base: 'adopted', power: 'adopt-policy', atomic: true }),
} satisfies Commands
