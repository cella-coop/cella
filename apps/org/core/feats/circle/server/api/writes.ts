import type { Db, Deps } from '@cella/org-db'
import * as circles from '../handlers/circle.ts'
import * as roles from '../handlers/role.ts'
import * as seats from '../handlers/seat.ts'
import { postgres } from '../drivers/pg/circles.ts'
import type { Amend, Arrange, Create, Enable, Hide, Icon, Install, Make, Remake, Retire, Saving, Show } from '../../shared/models/circle.ts'
import type { Add, Remove, RoleSeat } from '../../shared/models/seat.ts'

// The feat's writes, each handler bound to the Circles port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture.md, "Ports and drivers"). The layout's commands,
// `arrange`, `show`, `hide`, `enable`, `icon` and `saveView`, each take a
// list of items and answer what applied and what was refused
// (architecture.md, "Plural calls"), atomic as its label declares.

type Asked = { atomic?: boolean }

export const create = (input: Create, deps: Deps) => circles.create(input, deps, postgres)
export const amending = (input: Amend) => circles.amending(input, postgres)
export const amend = (input: Amend, deps: Deps) => circles.amend(input, deps, postgres)
export const arranging = (input: Arrange) => circles.arranging(input, postgres)
export const arrange = (items: Arrange[], deps: Deps, o: Asked = {}) => circles.arrange(items, deps, postgres, o)
export const showing = (input: Show) => circles.showing(input, postgres)
export const show = (items: Show[], deps: Deps, o: Asked = {}) => circles.show(items, deps, postgres, o)
export const hiding = (input: Hide) => circles.hiding(input, postgres)
export const hide = (items: Hide[], deps: Deps, o: Asked = {}) => circles.hide(items, deps, postgres, o)
export const enabling = (input: Enable) => circles.enabling(input, postgres)
export const enable = (items: Enable[], deps: Deps, o: Asked = {}) => circles.enable(items, deps, postgres, o)
export const install = (input: Install, deps: Deps) => circles.install(input, deps, postgres)
export const retire = (input: Retire, deps: Deps) => circles.retire(input, deps, postgres)
export const icon = (items: Icon[], deps: Deps, o: Asked = {}) => circles.icon(items, deps, postgres, o)
export const hold = (db: Db, held: string[]) => circles.hold(db, held, postgres)
export const saveView = (items: Saving[], deps: Deps, o: Asked = {}) => circles.saveView(items, deps, postgres, o)

export const make = (input: Make, deps: Deps) => roles.make(input, deps, postgres)
export const remaking = (input: Remake) => roles.remaking(input, postgres)
export const remake = (input: Remake, deps: Deps) => roles.remake(input, deps, postgres)

export const seating = (tx: Db, input: Add) => seats.seating(tx, input, postgres)
export const add = (input: Add, deps: Deps) => seats.add(input, deps, postgres)
export const remove = (input: Remove, deps: Deps) => seats.remove(input, deps, postgres)
export const seatRole = (input: RoleSeat, deps: Deps) => seats.seatRole(input, deps, postgres)
export const unseatRole = (input: RoleSeat, deps: Deps) => seats.unseatRole(input, deps, postgres)
