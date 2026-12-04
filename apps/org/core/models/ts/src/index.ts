// Core's models library: what every slice's models build on: the rule
// builder (architecture.md, "Rules, enforced twice"), and the lifecycle
// generator ("Lifecycles").
export { Cond, List, Term, day, decide, isSqlOnly, rule, truth } from './rule.ts'
export type { Compare, Day, Declared, Expr, Fields, Numeric, Refusal, Rule, SqlOnly, Value } from './rule.ts'
export { fieldOf, lifecycle } from './lifecycle.ts'
export type { Declaration, FieldOf, Lifecycle, Move, Moves, Readable, StampOf, Status, StepOf, Steppable, Stepped } from './lifecycle.ts'
