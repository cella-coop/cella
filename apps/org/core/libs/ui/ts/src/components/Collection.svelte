<script lang="ts">
  import { onMount, type Component } from 'svelte'
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import SlidersHorizontal from 'phosphor-svelte/lib/SlidersHorizontal'
  import Plus from 'phosphor-svelte/lib/Plus'
  import type { Column, Status } from '../models/view.ts'
  import {
    address,
    alike,
    arranged,
    fields,
    grouping,
    lanes,
    opens,
    LANE,
    PAGE,
    spec as preset,
    swimlane,
    widen,
    widened,
    type Cells,
    type Custom,
    type Pin,
    type Look,
    type Preset,
    type Shift,
    type Spec,
    under,
  } from '../models/query.ts'
  import { anchor, legend, period, placed } from '../models/calendar.ts'
  import { cellCurrency, widest } from '../models/format.ts'
  import { reorder } from '../models/drag.ts'
  import { abandon } from '../models/navigation.ts'
  import { control, focused, typing } from '../models/keys.ts'
  import { inked, inkOf } from '../models/ink.ts'
  import { mark, marks } from '../marks.ts'
  import { rule, type Entry as MenuEntry, type Item as MenuItem } from '../models/menu.ts'
  import { offers as offering, owner } from '../models/offer.ts'
  import { look as drawn } from '../models/prop.ts'
  import { recordIcon } from '../record-icons.ts'
  import { sortable } from '../attachments/sortable.ts'
  import { menued } from '../attachments/menu.ts'
  import type { Menus } from '../hooks/MenuState.svelte.ts'
  import { useMenu } from '../hooks/useMenu.ts'
  import { useWrites } from '../hooks/useWrites.ts'
  import { useCollection } from '../hooks/useCollection.ts'
  import { useCreate } from '../hooks/useCreate.ts'
  import { useDrag } from '../hooks/useDrag.ts'
  import { useMoves } from '../hooks/useMoves.ts'
  import { useRow } from '../hooks/useRow.ts'
  import { useShell } from '../hooks/useShell.ts'
  import { useViews } from '../hooks/useViews.ts'
  import { usePinned } from '../hooks/usePinned.ts'
  import { useOffers } from '../hooks/useOffers.ts'
  import Board from './Board.svelte'
  import ContextMenu from './ContextMenu.svelte'
  import Menu from './Menu.svelte'
  import More from './More.svelte'
  import Button from './Button.svelte'
  import ArrowRight from 'phosphor-svelte/lib/ArrowRight'
  import ArrowSquareOut from 'phosphor-svelte/lib/ArrowSquareOut'
  import Kanban from 'phosphor-svelte/lib/Kanban'
  import LinkIcon from 'phosphor-svelte/lib/Link'
  import { ends, verb } from '../verbs.ts'
  import Calendar from './Calendar.svelte'
  import Legend from './Legend.svelte'
  import Dialog from './Dialog.svelte'
  import Gallery from './Gallery.svelte'
  import Group from './Group.svelte'
  import Pill from './Pill.svelte'
  import Cell from './Cell.svelte'
  import DropIndicator from './DropIndicator.svelte'
  import FilterBar from './FilterBar.svelte'
  import Frame from './PageFrame.svelte'
  import Icon from './Icon.svelte'
  import Table from './Table.svelte'
  import Viewing from './Viewing.svelte'

  // The one collection component: the same header, view bar, filter bar
  // and rows for every collection, as a list, a table, a gallery, a
  // board or a calendar, and the drawer's View panel holding
  // how they are shown (layout, grouping, sort, fields; display only).
  // The filter bar always draws on its own line under the header, above
  // the rows, at one height: chips on the left, Search and + Filter on
  // the right (`FilterBar`). The view
  // bar's tabs are the collection's preset views, then the viewer's own;
  // the active one, and anything changed from it, live in the address, so
  // a view can be linked and the server renders it as it is. The rows are
  // the server's, kept, filtered and paged in SQL: the page of them the
  // address asks for, out of `kept`, of which `matched` hold the text
  // filter. Keyboard first: j and k move, Enter opens, / filters, f adds
  // a filter, c creates.
  let {
    name,
    title,
    icon,
    columns,
    rows,
    kept,
    matched,
    href,
    own,
    about,
    creates = [],
    status = [],
    empty = 'Nothing here yet.',
    caption,
    values = {},
    offers,
    groups = {},
    cells = {},
    views,
    view,
    spec,
    errors = [],
    today,
    look,
    shifts,
    sorted = null,
    declared = null,
    whole = false,
    tab,
    refused = {},
  }: {
    name: string
    title: string
    // The collection's icon, as the sidebar shows it.
    icon?: Component<any>
    caption?: string
    columns: Column[]
    rows: any[]
    // How many rows the view keeps, and how many of those hold its text
    // filter.
    kept: number
    matched: number
    href?: (row: any) => string | undefined
    // The row's own page, where `href` links it elsewhere.
    own?: (row: any) => string | undefined
    about?: unknown
    // The New forms, each under its title where there are several.
    creates?: { title?: string; form: Component<{ rows: any[]; about: any }> }[]
    status?: Status[]
    empty?: string
    // Each enumeration's values over the rows, for the editors' choices.
    values?: Record<string, string[]>
    // Whom its Filter and its View panel ask, once either opens, what they
    // offer of the fields `values` does not hold: those fields' values over
    // the rows the view's other conditions keep.
    offers?: () => PromiseLike<Record<string, string[]>>
    // How many rows each value of the field they are grouped by holds,
    // across every page.
    groups?: Record<string, number>
    // How many cards each of a board's lanes holds across every page,
    // under its swimlane's value where it has one.
    cells?: Cells
    // The preset views, each with how many rows it keeps.
    views: (Preset & { count: number })[]
    // The active view's id, and what it shows, as the server read them.
    view: string
    spec: Spec
    errors?: string[]
    today: string
    // How the collection looks before a view changes it, and the board
    // moves it makes writes.
    look: Look
    shifts: Shift[]
    // The field the rows are ordered by first, and which way, the view's
    // sort or else the collection's own order (`declared`), which a
    // table's header says.
    sorted?: { key: string; dir: 'ascending' | 'descending' } | null
    declared?: { key: string; dir: 'ascending' | 'descending' } | null
    // Whether the member's lens leaves the collection whole, as it does
    // one whose rows name no circle that owns them, which its header says.
    whole?: boolean
    // The record's tab it is listed in, scoped to the record: it draws no
    // frame, views or View panel of its own, under the record's header,
    // and every address it writes keeps the tab open. Its filters and
    // paging work as on its page; a view of it is not saved.
    tab?: string
    // Why the reader may not make each of the collection's writes on a
    // record, by the circle that owns it (`''` for none), then by the
    // write, as the server judged them for the rows drawn, before they are
    // made: a record's menu draws each such write unavailable, saying why.
    refused?: Record<string, Record<string, string>>
  } = $props()

  const typed = $derived(fields(columns))
  // The values the Filter and the View panel read: the page's, and what they
  // offer once one opens.
  const offered = useOffers(
    () => values,
    () => offers,
  )
  const state = useCollection(
    () => rows,
    // What is left to draw a page at a time; a board's lanes ask for
    // their own, and a calendar draws its days whole.
    () => (paging ? matched - rows.length : 0),
    () => spec.q,
    {
      // A filter typed, once the typing pauses, and a next page, each
      // asked of the server in the address.
      filter: (q) => {
        if (q !== spec.q) {
          change({ ...spec, q })
        }
      },
      more: () => {
        const q = new URLSearchParams(page.url.search)
        q.set('n', String(rows.length + PAGE))
        goto(`${page.url.pathname}?${q}`, { replace: true, reset: false }).catch(abandon)
      },
    },
  )
  // The keyboard's row, kept as the page is left and focused again when
  // history comes back to it, once the rows are drawn.
  const row = useRow()
  onMount(() =>
    row.follow(
      () => state.active,
      (i) => (state.active = i),
    ),
  )
  const shell = useShell()
  const saved = useViews(
    () => name,
    () => kept,
    (c) => customLink(c),
    () => resolved('all').layout,
  )
  const pinned = usePinned()
  const drag = useDrag()
  const writes = useWrites()
  // Its moves are kept by its page and its name, as a record's tabs may
  // list several collections.
  const where = () => `${page.url.pathname}#${name}`
  const moves = useMoves(where)
  // A drop a closed tab left in flight on this board is posted again
  // once the board shows its card, as it mounts or once its rows bring
  // the card, but only where its card still reads the column it left;
  // moved since, it is dropped and a notice says so. One whose card the
  // board does not show is left free for whichever shows it.
  moves.resume(
    () => rows.map((r) => ({ id: r.id, column: (by: string) => String(column(by)?.value(r) ?? '—') })),
    (write, to) => !!shifts.find((x) => x.action === write && x.to.includes(to))?.decides,
  )
  // New: the shell's one Dialog, holding the create forms.
  const create = useCreate()

  const hidden = $derived(new Set(spec.hide))
  const titled = $derived(columns.find((c) => c.role === 'title') ?? columns[0])
  // A row's own icon, of the curated set, where its collection's rows
  // carry one (a project's, a circle's): its own where it is set, else
  // the collection's, as a reference to one wears elsewhere (`Cell`).
  // A collection whose rows carry no `icon` field at all wears none here,
  // as before.
  const markOf = (row: unknown) => {
    const icoded = row as { icon?: string | null }
    return icoded && 'icon' in icoded ? (recordIcon(icoded.icon) ?? icon) : undefined
  }
  const subs = $derived(columns.filter((c) => c.role === 'sub'))
  // The trailing fields in their columns' order, but an amount last, so a
  // list's amounts stand in one column whatever chips come before them
  // (the transactions' categories, 20 Nov); fields a view chose keep its
  // order.
  const metas = $derived([
    ...columns.filter((c) => c.role === 'meta' && c.kind !== 'money'),
    ...columns.filter((c) => c.role === 'meta' && c.kind === 'money'),
  ])
  // A table's columns, but the one its rows are grouped by, which each
  // group's header names.
  const visible = $derived(arranged(columns, spec.order).filter((c) => c === titled || (!hidden.has(c.key) && c !== group?.by)))
  // A table's column moved in its header: the order of those shown, then
  // the rest as they stood, the same order the View panel keeps.
  function moved(from: number, to: number) {
    const now = reorder(visible, from, to)
    const all = arranged(columns, spec.order)
    change({ ...spec, q: state.filter, order: [...now, ...all.filter((c) => !now.includes(c))].map((c) => c.key) })
  }

  const active = $derived(views.find((v) => v.id === view))
  const custom = $derived(saved.find(view))
  // What a preset, or All for a custom view, shows over the collection's
  // look: what the server resolves an address against.
  const resolved = (id: string) => preset(views.find((v) => v.id === id), look)
  const base = $derived(custom?.spec ?? resolved(view))
  const dirty = $derived(!alike({ ...spec, q: state.filter }, base))

  const count = $derived(spec.q ? `${matched} of ${kept} · “${spec.q}”` : String(kept))
  const noun = $derived(title.toLowerCase())

  const link = (id: string, s: Spec) => {
    const to = `${page.url.pathname}${address(id, s, resolved(id))}`
    if (!tab) {
      return to
    }
    const [path, query = ''] = to.split('?')
    const q = new URLSearchParams(query)
    q.set('tab', tab)
    return `${path}?${q}`
  }
  const presetLink = (p: Preset) => link(p.id, resolved(p.id))
  const customLink = (c: Custom) => link(c.id, c.spec)
  // A view as Pinned holds it: at its own address, not with what is
  // changed from it, named by the collection where it is a preset.
  const customPin = (c: Custom): Pin => ({ collection: name, view: c.id, name: c.name, ...(c.icon ? { icon: c.icon } : {}), href: customLink(c) })
  const presetPin = (p: Preset): Pin => ({ collection: name, view: p.id, name: p.id === 'all' ? title : `${title}: ${p.name}`, ...(p.icon ? { icon: p.icon } : {}), href: presetLink(p) })

  // A chip's menu: what can be done to the view, here and
  // not in the View panel, which holds how it looks. Every view pins and
  // duplicates; the viewer's own also renames in place on its chip,
  // changes its icon and is deleted.
  function pinning(pin: Pin): MenuEntry {
    const on = pinned.pinned(pin.collection, pin.view)
    return on ? { label: 'Unpin from sidebar', onselect: () => pinned.unpin(pin.collection, pin.view) } : { label: 'Pin to sidebar', onselect: () => pinned.pin(pin) }
  }
  const presetMenu = (p: Preset): MenuEntry[] => [
    pinning(presetPin(p)),
    { label: 'Duplicate', onselect: () => opened(saved.duplicate({ id: p.id, name: p.id === 'all' ? title : p.name, icon: p.icon, spec: resolved(p.id) })) },
  ]
  const customMenu = (c: Custom): MenuEntry[] => [
    { label: 'Rename', onselect: () => saved.begin(c.id) },
    {
      label: 'Icon',
      icon: mark(c.icon),
      items: Object.entries(marks).map(([key, glyph]) => ({ label: key[0]!.toUpperCase() + key.slice(1), icon: glyph, checked: (c.icon ?? 'bookmark') === key, onselect: () => saved.mark(c.id, key) })),
    },
    pinning(customPin(c)),
    { label: 'Duplicate', onselect: () => opened(saved.duplicate(c)) },
    ...(shell.lens
      ? [
          { label: `Save to ${shell.lens.name}`, onselect: () => keep(c, false) },
          { label: 'Publish to the coop', onselect: () => keep(c, true) },
        ]
      : []),
    rule,
    { label: 'Delete', danger: true, onselect: () => remove(c.id) },
  ]

  // The rename's input takes the focus as it opens, its name chosen
  // whole; the chip takes it back as the keyboard ends it.
  const renamer = (el: HTMLInputElement) => {
    el.focus()
    el.select()
  }
  const returning = (id: string) => (el: HTMLElement) => {
    if (saved.back === id) {
      saved.back = null
      el.focus()
    }
  }
  function renameKey(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault()
      saved.commit(true)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      saved.cancel()
    }
  }

  // The gallery's and the board's cards: the view's fields, or the
  // collection's lines under a title and its trailing meta; and the
  // board's columns, an enumeration, person or circle: the view's own
  // `columns`, else, migrated in code, the one its `by` named before a
  // board had columns of its own, else the one the collection's look
  // names, else its first enumeration.
  const grouped = $derived(columns.find((c) => c.key === grouping({ layout: 'board', by: spec.by, columns: spec.columns }, typed, look)?.key))
  // A board's swimlanes: the field its rows group by, each lane holding
  // the whole set of columns; none for a single lane.
  const laning = $derived(columns.find((c) => c.key === swimlane(spec, typed)?.key))
  // Its values, declared then held, a row naming none gathering under
  // '', held back from `values`, the editors' choices, which never offer
  // it; `cells` counts it as any other lane's, so its swimlane draws
  // whenever a row holds none, never only while one is on the page.
  const swimlanes = $derived(laning ? lanes(look, laning.key, [...(values[laning.key] ?? []), ...('' in cells ? [''] : [])], laning.states) : [])
  // The field a list, a table or a gallery groups its rows by,
  // where the view names one: a header over each group's rows, with its
  // value and how many rows it holds across every page, a chevron that
  // collapses it (`state.collapsed`, `state.toggleGroup`) and, where the
  // collection offers New, a + that creates in it.
  const group = $derived.by(() => {
    const by = ['list', 'table', 'gallery'].includes(spec.layout) && spec.by ? columns.find((c) => c.key === grouping(spec, typed)?.key) : undefined
    return by && { by, counts: groups, month: by.kind === 'date', collapsed: state.collapsed, oncollapse: (v: string) => state.toggleGroup(v), oncreate: creates.length ? () => create.show() : undefined }
  })
  const opening = (i: number) => !!group && opens(state.shown, i, group.by.key, group.month)
  // The fields the view chooses, in its order, but those a layout always
  // shows: every layout's title.
  const chosen = (fixed: Column[]) => arranged(columns, spec.cards).filter((c) => spec.cards.includes(c.key) && !fixed.includes(c))
  // What Display offers to show, and what shows: a list's fields under
  // and after each row's title, the collection's lines and meta where the
  // view chooses none; else the cards' fields. A list takes the
  // look's own card fields as no choice, its cards' and not theirs.
  const fixed = $derived([titled])
  const choices = $derived(columns.filter((c) => !fixed.includes(c)))
  const lined = $derived(spec.layout === 'list')
  const choosing = $derived(spec.cards.length > 0 && !(lined && spec.cards.join() === (look.cards ?? []).join()))
  // What the rows are grouped by leaves them, as its header names it,
  // but where the view chose it.
  const shown = $derived(
    choosing ? chosen(fixed)
    : spec.layout === 'list' ? [...subs, ...metas].filter((c) => c !== group?.by)
    : [...subs, ...metas].filter((c) => c !== grouped && c !== laning && c !== group?.by),
  )
  // A list places each field it shows by its role: a line under the title
  // goes under it, any other after it, with the meta.
  const lines = $derived(shown.filter((c) => c.role === 'sub'))
  const after = $derived(shown.filter((c) => c.role !== 'sub'))

  // The calendar's date, the first when the view names none, and the
  // month or week around the day the address is at, else today's.
  const placing = $derived(typed.find((f) => f.key === spec.on) ?? typed.find((f) => f.type === 'date'))
  const shownPeriod = $derived(period(anchor(page.url.searchParams.get('at'), today), spec.span, today))
  // The field a calendar colours its cards by, where the view groups by
  // one, and its values in its board's order, which hand out the inks.
  const tinted = $derived(spec.layout === 'calendar' && spec.by ? columns.find((c) => c.key === grouping(spec, typed)?.key && c.kind !== 'date') : undefined)
  const tints = $derived(tinted ? lanes(look, tinted.key, values[tinted.key] ?? [], tinted.states) : [])
  // What the colours mean, over the rows the period shows: the drawer's
  // Legend.
  const keys = $derived(tinted && placing ? legend([...placed(state.shown, placing, shownPeriod, spec.sort !== null).values()].flat(), tinted.key, tints) : [])

  // A calendar draws its period even with no row on its days, so it keeps
  // its header and navigation; `kept` counts the view over the whole
  // collection, so only a collection with no rows says it is empty.

  // A list, a table and a gallery draw a page of rows at a time; a board
  // pages each lane on its own (`Board`), and a calendar places every row
  // on the days it shows.
  const paging = $derived(!((spec.layout === 'board' && grouped) || (spec.layout === 'calendar' && placing)))

  const at = (day: string | null) => {
    const q = new URLSearchParams(page.url.search)
    if (day) {
      q.set('at', day)
    } else {
      q.delete('at')
    }
    return `${page.url.pathname}?${q}`
  }

  // A change to what the active view shows, kept in the address; where
  // the viewer is in a calendar, `at`, is not the view's, and stays.
  function change(s: Spec) {
    const to = link(view, s)
    const where = page.url.searchParams.get('at')
    goto(where ? `${to}${to.endsWith('?') ? '' : '&'}at=${encodeURIComponent(where)}` : to, { replace: true, reset: false }).catch(abandon)
  }

  function opened(c: Custom) {
    goto(customLink(c)).catch(abandon)
  }

  // A view deleted from its chip; the open one leaves for All.
  function remove(id: string) {
    saved.remove(id)
    if (view === id) {
      goto(link('all', resolved('all'))).catch(abandon)
    }
  }

  // One of the viewer's own views saved to the circle they are in, as a
  // tab every member in it sees beside All, or published to the coop
  // too: the circle's write, signed as the acting member, which its
  // power refuses for anyone it does not grant.
  async function keep(c: Custom, published: boolean) {
    if (shell.lens) {
      await writes.shown(writes.send('view', [['collection', name], ['name', c.name], ['spec', JSON.stringify(c.spec)], ['published', String(published)]], shell.lens.id, 'circles'))
    }
  }

  // A card moved into another column, by a drop or its menu: the
  // collection's write for that move, sent for the item as its button
  // posts it, signed as the acting member, with the column it entered as
  // `to`, for a write that takes a card into any of several. The card is
  // drawn at once where it went, marked as moving, through its own intent
  // (`useMoves`); once the write stands the rows read again draw it there,
  // and refused it returns where it was and says why.
  function move(row: any, write: string, to: string, group?: string) {
    const s = shifts.find((x) => x.action === write && x.to.includes(to))
    const by = s?.by ?? ''
    void moves.move(row.id, write, by, String(column(by)?.value(row) ?? '—'), to, !!s?.decides, group)
  }

  // A board's lane's Show more: the next `LANE` of its cards, asked of
  // the server in the address beside what the other lanes ask, the
  // scroll and the focus kept.
  function widenLane(path: string[], drawn: number) {
    const q = new URLSearchParams(page.url.search)
    q.set('more', JSON.stringify(widen(widened(q, path.length), path, drawn + LANE)))
    goto(`${page.url.pathname}?${q}`, { replace: true, reset: false }).catch(abandon)
  }

  // A record's menu, one the rows of every layout share:
  // what opens it, where it is, and its link; then the writes a drag
  // makes from where it stands, each by its verb, or, where it may move
  // into any of several states, those under Move to, each running the
  // write its drag runs (`models/offer.ts`), drawn unavailable, saying
  // why, where the server judged the reader may not make it. Any other
  // write is its page's, which Open reaches.
  const records = useMenu(() => [])
  const column = (key: string) => columns.find((c) => c.key === key)
  const lanesOf = (key: string) => {
    const c = column(key)
    return c ? lanes(look, key, values[key] ?? [], c.states) : []
  }
  const word = (write: string) => write.charAt(0).toUpperCase() + write.slice(1)

  function entries(row: any): MenuEntry[] {
    const to = href?.(row)
    const why = refused[owner(row)] ?? {}
    const run = (write: string, at: string) => () => move(row, write, at)
    const links: MenuEntry[] = to
      ? [
          { label: 'Open', icon: ArrowRight, kbd: '↵', onselect: () => goto(to).catch(abandon) },
          { label: 'Open in new tab', icon: ArrowSquareOut, onselect: () => window.open(to, '_blank', 'noopener') },
          {
            label: 'Copy link',
            icon: LinkIcon,
            onselect: () => {
              const url = new URL(to, location.href).href
              if (!navigator.clipboard) {
                records.said = 'The browser refused to copy the link'
                return
              }
              navigator.clipboard.writeText(url).then(
                () => (records.said = `Link to ${titled.value(row)} copied`),
                () => (records.said = 'The browser refused to copy the link'),
              )
            },
          },
        ]
      : []
    const offered = offering(shifts, (by) => String(column(by)?.value(row) ?? ''), lanesOf)
    const moves: MenuEntry[] = offered.moves.flatMap((m) => {
      const c = column(m.by)
      if (!c) {
        return []
      }
      const steps: MenuItem[] = m.steps.map((s) => {
        const v = drawn(shell, s.value, c.kind, c.tone?.({ ...row, [c.key]: s.value }), c.record, c.states)
        return {
          label: v.shown,
          state: { stage: v.stage, tone: v.lead === 'stage' ? undefined : c.tone?.({ ...row, [c.key]: s.value }), ink: v.ink },
          checked: s.here,
          disabled: s.here ? undefined : why[s.write],
          onselect: s.here ? undefined : run(s.write, s.value),
        }
      })
      // Where the reader may make none of its moves, Move to says why
      // and opens nothing.
      const none = steps.filter((s) => !s.checked).every((s) => s.disabled)
      return [{ label: offered.moves.length > 1 ? `Move ${c.label.toLowerCase()} to` : 'Move to', icon: Kanban, items: steps, disabled: none ? steps.find((s) => s.disabled)?.disabled : undefined }]
    })
    const verbs: MenuItem[] = offered.verbs.map((v) => ({ label: word(v.write), danger: ends(v.write), disabled: why[v.write], onselect: run(v.write, v.to) }))
    // The writes that end the record last, after those that keep it.
    const doing = [...moves, ...verbs.filter((v) => !v.danger), ...verbs.filter((v) => v.danger)]
    return [...links, ...(links.length && doing.length ? [rule] : []), ...doing]
  }
  // Every layout's records open it, where they offer anything: a link or
  // a write.
  const menus: Menus | undefined = $derived(
    href || shifts.length ? { state: records, opening: (row: any) => ({ items: () => entries(row), label: String(titled.value(row) ?? row.id) }) } : undefined,
  )

  function open(i: number) {
    const target = state.shown[i] && href?.(state.shown[i])
    if (target) {
      goto(target).catch(abandon)
    }
  }

  // A new view: its chip made at once, holding what is shown, and named
  // in place on it, as a chip is renamed; its icon is its menu's (the
  // operator, 20 Nov: never a form in the View panel).
  async function naming() {
    const view = saved.save({ ...spec, q: state.filter })
    // Named once it is open: begun before, the navigation took the
    // input's focus and its blur ended the naming at once.
    await goto(customLink(view)).catch(abandon)
    saved.begin(view.id)
  }

  // The filter bar's Save: through the view's own save, as its Save
  // always went, a viewer's own view updated at once, a preset's saved as
  // a new one, named on its chip.
  function saveView() {
    if (custom) {
      saved.update(custom.id, { ...spec, q: state.filter })
    } else {
      naming()
    }
  }

  // Reset: back to what the open view shows before this page's own
  // changes, in the address and in the filter still being typed.
  function reset() {
    state.filter = base.q
    state.adding = null
    state.searching = false
    change(base)
    state.refocus()
  }

  function onkeydown(e: KeyboardEvent) {
    // While a dialog is open, the rows behind it take no key.
    if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || create.open || document.querySelector('dialog[open], [aria-modal="true"]')) {
      return
    }
    if (typing(e)) {
      if (e.target === state.search && e.key === 'Escape') {
        e.preventDefault()
        state.collapse()
      }
      if (e.target === state.search && e.key === 'ArrowDown') {
        state.enter()
      }
      return
    }
    if (e.key === 'j' || e.key === 'ArrowDown') {
      state.move(1)
      e.preventDefault()
    } else if (e.key === 'k' || e.key === 'ArrowUp') {
      state.move(-1)
      e.preventDefault()
    } else if (e.key === 'Enter' && state.active >= 0 && !control(e)) {
      open(state.active)
    } else if (e.key === '/') {
      e.preventDefault()
      state.searching = true
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault()
      state.openAdd()
    } else if (e.key === 'c' && creates.length) {
      create.show()
      e.preventDefault()
    }
  }
</script>

<svelte:window {onkeydown} />

<!-- A group's header in a list, over the first of its rows. -->
{#snippet head(row: any)}
  {#if group}
    {const value = $derived(under(row, group.by.key, group.month))}
    <li class="group">
      <Group
        by={group.by}
        {row}
        {value}
        month={group.month}
        count={group.counts[value] ?? 0}
        collapsed={group.collapsed.has(value)}
        oncollapse={() => group.oncollapse(value)}
        oncreate={group.oncreate}
      />
    </li>
  {/if}
{/snippet}

{#snippet viewing()}
  <Viewing
    {name}
    {spec}
    fields={typed}
    {columns}
    {titled}
    values={offered.values}
    {shown}
    {choices}
    grouped={grouped?.key}
    swimlane={laning?.key}
    placing={placing?.key}
    {declared}
    opened={base}
    {whole}
    onchange={change}
    changed={dirty}
    keep={saveView}
    discard={reset}
  />
  {#if tinted && keys.length}
    <Legend by={tinted} {keys} muted={state.muted} ontoggle={(v) => state.mute(v)} />
  {/if}
{/snippet}

{#if tab}
  {@render listed()}
{:else}
<Frame
  {title}
  {icon}
  {count}
  {caption}
  badges={status.map((s) => s(about)).filter((b) => b !== undefined)}
  panels={[{ id: 'view', label: 'View', icon: SlidersHorizontal, body: viewing, note: dirty ? 'unsaved changes' : undefined }]}
>
  {#snippet actions()}
    {#if creates.length}
      <Button tone="primary" kbd="c" onclick={() => create.show()}><Icon icon={Plus} />New</Button>
    {/if}
  {/snippet}

  {#snippet bar()}
  <nav class="viewbar" aria-label="Views">
    <ul>
      {#each views as v (v.id)}
        <li>
          <ContextMenu label="view {v.name}" items={presetMenu(v)} always>
            <Pill
              href={presetLink(v)}
              on={view === v.id}
              icon={mark(v.icon ?? (v.id === 'all' ? 'all' : undefined))}
              title="View {v.name} {noun} {v.count}"
              onclick={() => {
                state.filter = ''
                state.searching = false
                state.adding = null
              }}
            >
              {v.name}
            </Pill>
          </ContextMenu>
        </li>
      {/each}
    </ul>
    <!-- The viewer's own views, which they drag into their order. -->
    <ul
      {@attach sortable(drag, {
        list: 'views',
        axis: 'x',
        label: (i) => saved.list[i]?.name ?? 'view',
        onmove: (from, to) => saved.arrange(from, to),
      })}
    >
      {#each saved.list as c, i (c.id)}
        <DropIndicator show={drag.before('views', i)} axis="x" />
        <li data-drag-item="views" data-drag-index={i}>
          {#if saved.renaming === c.id}
            <!-- Renamed in place: the chip an input holding its name, its
                 icon kept before it, kept on Enter or as it loses the
                 focus, dropped on Escape. -->
            <span class="renaming">
              <Icon icon={mark(c.icon)} size="1em" />
              <input
                class="rename"
                bind:value={saved.draft}
                size={Math.max(saved.draft.length, 4)}
                aria-label="Rename view {c.name}"
                onkeydown={renameKey}
                onblur={() => saved.commit()}
                {@attach renamer}
              />
            </span>
          {:else}
            <ContextMenu label="view {c.name}" items={customMenu(c)} always>
              <Pill
                href={customLink(c)}
                on={view === c.id}
                icon={mark(c.icon)}
                title="View {c.name} {noun} {saved.tallies[c.id] ?? ''}"
                aria-roledescription="draggable view"
                data-drag-handle
                onclick={() => {
                  state.filter = c.spec.q
                  state.searching = false
                  state.adding = null
                }}
                {@attach returning(c.id)}
              >
                {c.name}
              </Pill>
            </ContextMenu>
          {/if}
        </li>
      {/each}
      <DropIndicator show={drag.before('views', saved.list.length)} axis="x" />
    </ul>
    <button class="new" title="Save this as a view" aria-label="Save this as a view" onclick={naming}><Icon icon={Plus} /></button>
  </nav>
  {/snippet}

  {@render listed()}
</Frame>
{/if}

<!-- What the collection lists under its header: its filter bar, New's
     dialog and its rows; a record's tab draws them alone. -->
{#snippet listed()}
  <FilterBar {spec} {base} fields={typed} values={offered.values} onchange={change} lens={shell.lens && !whole ? shell.lens.name : null} />

  {#if errors.length}
    <div role="status">
      <ul class="errors">
        {#each errors as e (e)}<li>{e}</li>{/each}
      </ul>
    </div>
  {/if}

  <!-- New's dialog, in the top layer: the create forms, each under its
       title where there are several, mounted only while it is open. A
       page draws no create form. -->
  {#if creates.length}
    <Dialog bind:dialog={create.dialog} title="New in {title}" oncancel={() => create.close()} onclose={() => create.closed()}>
      {#if create.open}
        <!-- Keyed by the form, which stays as the rows read again, so a
             refused form keeps what was typed. -->
        {#each creates as c (c.form)}
          {const Create = $derived(c.form)}
          {#if creates.length > 1}<h3 class="creates">{c.title ?? 'New'}</h3>{/if}
          <Create {rows} {about} />
        {/each}
      {/if}
    </Dialog>
  {/if}

  <div class="rows">
    {#if state.shown.length === 0 && !(spec.layout === 'calendar' && placing && kept > 0)}
      <p class="empty">{spec.q ? `Nothing matches “${spec.q}”.` : empty}</p>
    {:else if spec.layout === 'table'}
      <Table
        columns={visible}
        rows={state.shown}
        {href}
        active={state.active}
        stop={state.stop}
        onfocusrow={(i) => (state.active = i)}
        {sorted}
        onsort={(key) => change({ ...spec, q: state.filter, sort: { field: key, dir: sorted?.key === key && sorted.dir === 'ascending' ? 'desc' : 'asc' } })}
        onmove={moved}
        {group}
        mark={markOf}
        {menus}
      />
    {:else if spec.layout === 'gallery'}
      <Gallery rows={state.shown} {titled} {shown} {href} {group} mark={markOf} {menus} />
    {:else if spec.layout === 'board' && grouped}
      <Board
        rows={state.shown}
        by={grouped}
        lanes={lanes(look, grouped.key, values[grouped.key] ?? [], grouped.states)}
        swimlane={laning}
        {swimlanes}
        collapsed={state.collapsed}
        oncollapse={(v) => state.toggleGroup(v)}
        {titled}
        {shown}
        {href}
        {shifts}
        {moves}
        onshift={(row, s, _, to, group) => move(row, s.action, to, group)}
        oncreate={creates.length ? () => create.show() : undefined}
        {cells}
        onmore={widenLane}
        mark={markOf}
        {menus}
      />
    {:else if spec.layout === 'calendar' && placing}
      <Calendar rows={state.shown} on={placing} period={shownPeriod} {titled} {shown} {href} link={at} sorted={spec.sort !== null} by={tinted} order={tints} muted={state.muted} {menus} />
    {:else}
      <ul class="list" class:nested={!!group}>
        {#each state.shown as row, i (row.id)}
          {const to = $derived(href?.(row))}
          {#if opening(i)}{@render head(row)}{/if}
          <!-- svelte-ignore a11y_no_noninteractive_tabindex: the keyboard roves the rows, one in the tab order, so a screen reader reads the row it is on -->
          {#if !group || !group.collapsed.has(under(row, group.by.key, group.month))}
          <li
            class:active={i === state.active}
            class:menued={!!menus}
            tabindex={i === state.stop ? 0 : -1}
            onfocusin={() => (state.active = i)}
            {@attach focused(i === state.active)}
            {@attach menus && menued(menus.state, () => menus.opening(row))}
          >
            <span class="main">
              {const rowIcon = $derived(markOf(row))}
              {#if to}
                <a href={to} class="title stretched" tabindex="-1">{#if rowIcon}<span class="mark" style={inked(inkOf(String(titled.value(row))))}><Icon icon={rowIcon} /></span>{/if}{titled.value(row)}</a>
              {:else}
                <span class="title">{#if rowIcon}<span class="mark" style={inked(inkOf(String(titled.value(row))))}><Icon icon={rowIcon} /></span>{/if}{titled.value(row)}</span>
              {/if}
              {#each lines as c (c.key)}
                <span class="sub"><Cell value={c.value(row)} kind={c.kind} tone={c.tone?.(row)} states={c.states} record={c.record} currency={cellCurrency(c, row)} /></span>
              {/each}
            </span>
            <span class="meta">
              {#each after as c (c.key)}
                {#if c.kind === 'date'}
                  <!-- A date takes the width of the widest, an empty one its dim dash in the same box, so what comes before it lines up down the list. -->
                  <span class="dated"><span class="widest" aria-hidden="true">{widest}</span><Cell value={c.value(row)} kind="date" tone={c.tone?.(row)} currency={cellCurrency(c, row)} /></span>
                {:else if c.kind === 'money'}
                  <span class="amount"><Cell value={c.value(row)} kind="money" tone={c.tone?.(row)} currency={cellCurrency(c, row)} /></span>
                {:else}
                  <Cell value={c.value(row)} kind={c.kind} tone={c.tone?.(row)} states={c.states} record={c.record} currency={cellCurrency(c, row)} />
                {/if}
              {/each}
            </span>
            {#if menus}
              <More menu={menus.state} label={menus.opening(row).label} opening={() => menus.opening(row)} at="row" />
            {/if}
          </li>
          {/if}
        {/each}
      </ul>
    {/if}
    {#if menus}
      <Menu menu={menus.state} says />
    {/if}
    {#if paging && state.left > 0}
      <p class="more">
        <Button lead={verb('Show')} onclick={() => state.extend()}>Show {Math.min(state.left, PAGE)} more</Button>
        <span>{state.shown.length} of {matched}</span>
      </p>
    {/if}
  </div>
{/snippet}

<style>
  /* The view bar: quiet tabs, the active one on a sunk fill,
     and the button that saves what is shown as a new view. */
  .viewbar {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .viewbar ul {
    display: flex;
    gap: var(--space-1);
    list-style: none;
    margin: 0;
    padding: 0;
  }
  /* Each chip keeps room at its end for its menu's ⋯, always shown, so
     the ⋯ covers none of its name (the operator, 20 Nov). */
  .viewbar :global(.pill) {
    padding-inline-end: calc(var(--space-2) + 1rem);
  }
  /* A view renamed in place: an input of its chip's shape and type, as
     wide as the name, ringed as a field holding the focus. */
  /* The icon stands inside the input's start, where the chip wore it. */
  .renaming {
    position: relative;
    display: inline-flex;
    align-items: center;
  }
  .renaming > :global(svg) {
    position: absolute;
    inset-inline-start: var(--space-2);
    color: var(--text-muted);
    pointer-events: none;
  }
  /* The chip's own box while it is being renamed (`Pill`, and the room the
     view bar keeps for its ⋯): its height, its 1px edge, its padding, as
     wide as its name, so it neither grows nor shifts; the focus ring is
     a shadow, which takes no room. */
  .rename {
    box-sizing: border-box;
    width: auto;
    min-width: 4ch;
    field-sizing: content;
    height: 1.6rem;
    min-height: 0;
    padding: 0 calc(var(--space-2) + 1rem) 0 calc(var(--space-2) + 1em + var(--space-1));
    border: 1px solid var(--line);
    background: var(--sunk);
    border-radius: var(--radius-pill);
    font-size: var(--text-sm);
    font-weight: 700;
    color: var(--text);
  }
  .new {
    display: grid;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    border: none;
    border-radius: var(--radius-control);
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }
  .new:hover {
    background: var(--hover);
    color: var(--text);
  }
  /* A create form's title, where New holds several. */
  .creates {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 500;
    color: var(--text-muted);
  }
  .errors {
    margin: 0;
    padding: var(--space-2) var(--space-3);
    list-style: none;
    border-radius: var(--radius-control);
    background: var(--warning-soft);
    color: var(--warning-text);
    font-size: var(--text-sm);
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .list li {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    min-height: var(--row);
    padding: 0 var(--space-3);
    border-radius: var(--radius-control);
    font-size: var(--text-sm);
  }
  /* A row with a menu keeps room at its end for its ⋯, shown on hover and
     focus, so it covers none of the row's figures. */
  .list li.menued {
    padding-inline-end: calc(1.5rem + var(--space-3));
  }
  .list li:not(.group):hover,
  .list li.active {
    --surface: var(--hovered);
    background: var(--hover);
  }
  /* A group's header: a quiet line over its rows, with room above it. */
  .list li.group {
    min-height: 0;
    padding: var(--space-3) var(--space-3) var(--space-1);
  }
  /* The first group has nothing above it but the filter bar, which keeps
     its own gap: no room of its own above it. */
  .list li.group:first-child {
    padding-top: 0;
  }
  /* Grouped, the rows sit inset from their group's bar at both ends, so
     each reads as held by the header above it. */
  .list.nested li:not(.group) {
    margin-inline: var(--space-3);
  }
  /* The title's link covers its row, so the whole row opens the item. */
  .stretched::after {
    content: '';
    position: absolute;
    inset: 0;
  }
  /* Centred, not on the baseline: a line under the title clips its
     overflow, which puts its baseline at its foot, and may be a chip. */
  .main {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    gap: var(--space-3);
    min-width: 0;
    overflow: hidden;
  }
  .title {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    font-weight: 500;
    white-space: nowrap;
  }
  .title .mark {
    display: inline-flex;
    flex: none;
    color: var(--mark);
  }
  .sub {
    color: var(--text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .meta {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    flex-shrink: 0;
  }
  /* A trailing amount's box: wide enough for most, in tabular figures,
     at its end, so the chips before it line up down the list. */
  .amount {
    display: inline-flex;
    justify-content: flex-end;
    min-width: 11ch;
    font-variant-numeric: tabular-nums;
  }
  /* A trailing date's box: as wide as the widest date, in tabular
     figures, the date or its dash at its end. */
  .dated {
    display: inline-grid;
    justify-items: end;
    font-variant-numeric: tabular-nums;
  }
  .dated > :global(*) {
    grid-area: 1 / 1;
  }
  .widest {
    visibility: hidden;
  }
  .empty {
    color: var(--text-muted);
    padding: var(--space-4) var(--space-3);
  }
  .more {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    margin: var(--space-3) 0 0;
    padding-inline: var(--space-3);
    font-size: var(--text-sm);
    color: var(--text-muted);
  }
</style>
