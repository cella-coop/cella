import type { Attachment } from 'svelte/attachments'
import type { MenuState, Opening, Point } from '../hooks/MenuState.svelte.ts'

// Where a menu opens under an element, as from its ⋯ or the keyboard:
// below it, flipped above or leftward where it would pass the window.
export const under = (el: Element): Point => {
  const r = el.getBoundingClientRect()
  return { x: r.left, y: r.bottom + 4, above: r.top - 4, before: r.right }
}

const focusable = 'a[href], button, input, [tabindex]:not([tabindex="-1"])'

// What the focus goes back to as the menu shuts: the target itself where
// it takes the focus, as a row the keyboard roves, else its control the
// event is on, else its first.
const control = (el: HTMLElement, from: EventTarget | null): HTMLElement | null => {
  if (el.hasAttribute('tabindex')) {
    return el
  }
  const on = (from as Element | null)?.closest?.(focusable) as HTMLElement | null
  return on && el.contains(on) ? on : el.querySelector<HTMLElement>(focusable)
}

// A target of a context menu: a right click opens `menu` at the pointer,
// a long press on touch where the finger rests (a tap still follows a
// link, a drag still drags), and the Menu key or Shift+F10 under the
// target where it holds the focus, on its first item. `opening` is what
// the target opens it with, where one menu serves many targets, as a
// collection's rows; none opens a menu's own items, as a chip's. The
// target is marked `data-menu`, so its ⋯ shows on hover and on focus.
export const menued =
  (menu: MenuState, opening?: () => Opening): Attachment<HTMLElement> =>
  (el) => {
    const opened = () => opening?.() ?? null
    function oncontextmenu(e: MouseEvent) {
      e.preventDefault()
      e.stopPropagation()
      // The keyboard opened it already, and the browser follows its key
      // with a context menu of its own.
      if (menu.open && menu.keyed) {
        return
      }
      const from = control(el, e.target)
      // A context menu the keyboard asked for, where the browser sends one
      // for Shift+F10 or the Menu key, comes at no point.
      if (e.clientX === 0 && e.clientY === 0 && from) {
        menu.show(under(from), from, true, opened())
      } else {
        menu.show({ x: e.clientX, y: e.clientY, above: e.clientY, before: e.clientX }, from, false, opened())
      }
    }
    function onkeydown(e: KeyboardEvent) {
      if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
        const from = control(el, e.target)
        if (from) {
          e.preventDefault()
          e.stopPropagation()
          menu.show(under(from), from, true, opened())
        }
      }
    }
    // A long press's release is the press's click, not the target's.
    function onclick(e: MouseEvent) {
      if (menu.swallow()) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    const down = (e: PointerEvent) => menu.hold(e, control(el, e.target), opened())
    const drift = (e: PointerEvent) => menu.drift(e)
    const release = () => menu.release()
    const on = [
      ['contextmenu', oncontextmenu],
      ['keydown', onkeydown],
      ['pointerdown', down],
      ['pointermove', drift],
      ['pointerup', release],
      ['pointercancel', release],
    ] as const
    for (const [type, fn] of on) {
      el.addEventListener(type, fn as EventListener)
    }
    el.addEventListener('click', onclick, { capture: true })
    el.setAttribute('data-menu', '')
    return () => {
      for (const [type, fn] of on) {
        el.removeEventListener(type, fn as EventListener)
      }
      el.removeEventListener('click', onclick, { capture: true })
      el.removeAttribute('data-menu')
    }
  }
