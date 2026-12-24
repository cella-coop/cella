// owned: the ops with a power that register no owning resolver, each
// judged over the circle its payload names, with why: each makes a
// record, where the record will sit, or its record is a circle, or is
// keyed by the circle it names (architecture.md, "Permission
// propagation"). An op on a record that exists is never one of them: it
// registers how its record's circle is read from the record
// (`circle_person.register_owning`), so a payload naming another circle
// is judged over the record's own. `cella check flows` refuses an op with
// a power that registers none, is not the root's by design
// (`circle.register_rootward`) and is not listed here, and a listed op
// that registers one, is the root's or holds no power; `cella test e2e
// owned` holds the list equal to what the database registers. The
// repository checked holds it, so a tree the tests build lists its own.

export const named = new Map([
  ['account:period:open', "makes a month's period"],
  ['account-transaction:entry:carry', 'makes an entry, binding the accounts it opens'],
  ['bill:bill:record', 'makes a bill'],
  ['circle:circle:icon', 'its record is the circle it names'],
  ['circle:feature:arrange', 'its record is the circle it names'],
  ['circle:feature:enable', 'its record is the circle it names'],
  ['circle:group:show', 'its record is the circle it names'],
  ['circle:item:hide', 'its record is the circle it names'],
  ['circle:view:save', 'makes a view of the circle it names'],
  ['circle-person:agent:add', 'makes an agent'],
  ['contact:contact:add', 'makes a contact'],
  ['document:document:create', 'makes a document'],
  ['expense:expense:capture', 'makes an expense'],
  ['field:field:define', 'makes a field of the circle it names'],
  ['import:run:record', "makes an import's run"],
  ['invoice:invoice:issue', 'makes an invoice'],
  ['meeting:meeting:schedule', 'makes a meeting'],
  ['membership:member:invite', 'makes a member'],
  ['motion:motion:propose', 'makes a motion'],
  ['payslip:run:generate', "makes a month's run"],
  ['person:device:enrol', 'makes a device'],
  ['project:project:create', 'makes a project'],
  ['proposal:proposal:draft', 'makes a proposal'],
  ['task:task:create', 'makes a task'],
  ['timesheet:entry:log', 'makes a time entry'],
  ['timesheet:period:approve', "its record, a member's month, is keyed by the circle it names"],
  ['timesheet:period:submit', "its record, a member's month, is keyed by the circle it names"],
])
