import type { Db, Deps } from '@cella/org-db'
import * as circles from '../handlers/circle.ts'
import * as founds from '../handlers/found.ts'
import * as roles from '../handlers/role.ts'
import * as seats from '../handlers/seat.ts'
import { postgres } from '../drivers/pg/circles.ts'
import type { Amend, Arrange, Create, Enable, Found, Hide, Icon, Install, Make, Remake, Retire, Saving, Show } from '../../shared/models/circle.ts'
import type { Add, HeldSeat, Join, Part, Remove, RoleSeat } from '../../shared/models/seat.ts'

// The feat's writes, each handler bound to the Circles port's pg driver,
// so the shell, a graft and a test call them by name and never see the
// port (architecture/package.md, "Ports and drivers, laid out"). Every command takes a list
// of items and answers what applied and what was refused (architecture/record-changes.md,
// "Plural calls"), atomic as its label declares, by the name
// tools/calls.mjs gives its op: `arrange`, `show`, `hideItem` and
// `enable` write the motion's op or the holder's at once, and
// `arrangeFeature`, `showGroup` and `enableFeature` are the same
// functions by the holder's ops' names.

type Asked = { atomic?: boolean }

export const create = (items: Create[], deps: Deps, o: Asked = {}) => circles.create(items, deps, postgres, o)
export const found = (items: Found[], deps: Deps, o: Asked = {}) => founds.found(items, deps, postgres, o)
// Circle's part of a founding, whose state and payload the founding's
// write runs inside its own.
export const founding = (input: Found) => founds.founding(input, postgres)
export const amending = (input: Amend) => circles.amending(input, postgres)
export const amend = (items: Amend[], deps: Deps, o: Asked = {}) => circles.amend(items, deps, postgres, o)
export const arranging = (input: Arrange) => circles.arranging(input, postgres)
export const arrange = (items: Arrange[], deps: Deps, o: Asked = {}) => circles.arrange(items, deps, postgres, o)
export const arrangeFeature = arrange
export const showing = (input: Show) => circles.showing(input, postgres)
export const show = (items: Show[], deps: Deps, o: Asked = {}) => circles.show(items, deps, postgres, o)
export const showGroup = show
export const hiding = (input: Hide) => circles.hiding(input, postgres)
export const hideItem = (items: Hide[], deps: Deps, o: Asked = {}) => circles.hide(items, deps, postgres, o)
export const enabling = (input: Enable) => circles.enabling(input, postgres)
export const enable = (items: Enable[], deps: Deps, o: Asked = {}) => circles.enable(items, deps, postgres, o)
export const enableFeature = enable
export const install = (items: Install[], deps: Deps, o: Asked = {}) => circles.install(items, deps, postgres, o)
export const retire = (items: Retire[], deps: Deps, o: Asked = {}) => circles.retire(items, deps, postgres, o)
export const icon = (items: Icon[], deps: Deps, o: Asked = {}) => circles.icon(items, deps, postgres, o)
export const hold = (db: Db, held: string[]) => circles.hold(db, held, postgres)
export const saveView = (items: Saving[], deps: Deps, o: Asked = {}) => circles.saveView(items, deps, postgres, o)

export const makeRole = (items: Make[], deps: Deps, o: Asked = {}) => roles.makeRole(items, deps, postgres, o)
export const remaking = (input: Remake) => roles.remaking(input, postgres)
export const amendRole = (items: Remake[], deps: Deps, o: Asked = {}) => roles.amendRole(items, deps, postgres, o)

export const seating = (tx: Db, input: Add) => seats.seating(tx, input, postgres)
export const seatingHeld = (tx: Db, input: HeldSeat) => seats.seatingHeld(tx, input, postgres)
export const unseatingHeld = (tx: Db, input: HeldSeat) => seats.unseatingHeld(tx, input, postgres)
export const joining = (tx: Db, input: Join) => seats.joining(tx, input, postgres)
export const parting = (tx: Db, input: Part) => seats.parting(tx, input, postgres)
export const addSeat = (items: Add[], deps: Deps, o: Asked = {}) => seats.addSeat(items, deps, postgres, o)
export const removeSeat = (items: Remove[], deps: Deps, o: Asked = {}) => seats.removeSeat(items, deps, postgres, o)
export const seatRole = (items: RoleSeat[], deps: Deps, o: Asked = {}) => seats.seatRole(items, deps, postgres, o)
export const unseatRole = (items: RoleSeat[], deps: Deps, o: Asked = {}) => seats.unseatRole(items, deps, postgres, o)
