// joined: the grafts still reading a feat they join by its tables, each
// with the tables it reads, until the read path moves them to the feat's
// published queries, and a guard's to its guard query (architecture.md,
// "Permissions"; "Layers and state", L7). The SQL check refuses a graft's
// read of a joined feat's table that is not listed here, naming the
// published queries to read instead, and a listed table the graft no
// longer reads, so the list only shrinks. `feat-check` counts it.

export const pending = new Map([
  // Its shared sums alone, `invoiced`, which read as their owner, every
  // reader's: Postgres reads a reader's query nested in them as their
  // reader, so they read the table until invoice publishes what they sum.
  ['invoice-project', ['invoice.invoice']],
  // Its share before an approval alone, `work_share`, which reads as its
  // owner, a worker's whoever reads the distribution.
  ['payslip-returns', ['returns.distribution']],
  // Its share before an approval alone, `time_share`, as payslip-returns's
  // `work_share` reads it.
  ['returns-timesheet', ['returns.distribution']],
])
