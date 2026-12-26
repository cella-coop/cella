// whose: the ops a mandate scoped to its holder covers that register no
// person their record concerns, each with why: its payload names only its
// record's id, or its record is made by the write itself as its actor's,
// so no function of the payload alone reads whose it is
// (architecture/commands.md, "Every power from a mandate"). Core's guard
// on its power takes the actor as the record's person
// (`circle_person.whose`), and its feat's own guard keeps "their own"
// until its payload names its person and it registers it by
// `circle.lets_own`. `cella check feats` refuses an op such a mandate
// covers that registers no person and is not listed here, and a listed op
// that registers one or that no such mandate covers, so the list only
// shrinks.

export const listed = new Map([
  ['circle-person:agent:add', "makes an agent its actor answers for, which circle-person's guard holds"],
  ['circle-person:device:enrol', "names only the agent, whose answering person circle-person's guard holds"],
  ['circle-person:device:unenrol', "names only the agent's device, whose answering person circle-person's guard holds"],
  ['circle-person:mandate:grant', "names only the agent, whose answering person circle-person's guard holds"],
  ['circle-person:mandate:renew', "names only the agent's mandate, which circle-person's guard holds to the agent itself"],
  ['circle-person:mandate:revoke', "names only the agent's mandate, whose answering person circle-person's guard holds"],
  ['expense:expense:capture', 'makes an expense, its claimant the actor'],
  ['expense:expense:submit', "names only its expense, which expense's guard holds to its claimant"],
  ['expense:expense:update', "names only its expense, which expense's guard holds to its claimant"],
  ['expense-file:expense:attach', "names only its expense, which expense's guard holds to its claimant"],
  ['expense-project:expense:rebill', "names only its expense, which expense's guard holds to its claimant"],
  ['import:run:record', "makes an import's run, its actor's"],
  ['person:device:revoke', "names only the device's key, which person's guard holds to the actor's own"],
  ['report:report:save', "names only its report, which report's guard holds to its author"],
  ['timesheet:entry:correct', "names only its entry, which timesheet's guard holds to its worker"],
])
