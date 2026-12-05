import type { Attachment } from 'svelte/attachments'

// A tooltip in the top layer, kept inside the window: attached to the
// popover that sits right after the button it explains, shown as the
// pointer rests on the button or the keyboard focuses it, hidden by
// Escape, a pointer leaving or the button losing focus. The app's one way
// to put a sentence behind an icon, never a native `title`. Opens below
// its button, flipped above where there is no room left under it, as a
// trigger near the viewport's own foot (a demo's banner) needs.
export const tip: Attachment<HTMLElement> = (el) => {
  const button = el.previousElementSibling as HTMLElement
  const on = handlers(() => el)
  const listeners = [['pointerenter', on.onpointerenter], ['focus', on.onfocus], ['pointerleave', on.onpointerleave], ['blur', on.onblur], ['keydown', on.onkeydown]] as const
  for (const [type, fn] of listeners) {
    button.addEventListener(type, fn as EventListener)
  }
  return () => {
    hide(el)
    for (const [type, fn] of listeners) {
      button.removeEventListener(type, fn as EventListener)
    }
  }
}

// The same tooltip given by its button instead, spread on it, which
// finds its popover by `aria-describedby`: for a tooltip drawn after its
// page, as a mark is when a write settles, where the attachment was seen
// never to run (Svelte's async mode appears to defer its effect, which
// never then runs), so the tooltip never showed; a button's own handlers
// are bound with it.
export const tipped = handlers((button) => button.ownerDocument.getElementById(button.getAttribute('aria-describedby') ?? ''))

function handlers(popover: (button: HTMLElement) => HTMLElement | null) {
  const at = (e: Event) => {
    const button = e.currentTarget as HTMLElement
    return { button, el: popover(button) }
  }
  return {
    onpointerenter: (e: PointerEvent) => show(at(e)),
    onfocus: (e: FocusEvent) => show(at(e)),
    onpointerleave: (e: PointerEvent) => hide(at(e).el),
    onblur: (e: FocusEvent) => hide(at(e).el),
    onkeydown: (e: KeyboardEvent) => {
      const { el } = at(e)
      if (e.key === 'Escape' && el?.matches(':popover-open')) {
        e.stopPropagation()
        hide(el)
      }
    },
  }
}

const margin = 8

function show({ button, el }: { button: HTMLElement; el: HTMLElement | null }) {
  if (!el) {
    return
  }
  if (!el.matches(':popover-open')) {
    el.showPopover()
  }
  const r = button.getBoundingClientRect()
  const w = el.offsetWidth
  const h = el.offsetHeight
  const window = el.ownerDocument.defaultView ?? globalThis
  el.style.left = `${Math.max(margin, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - margin - w))}px`
  el.style.top = r.bottom + 6 + h <= window.innerHeight - margin ? `${r.bottom + 6}px` : `${Math.max(margin, r.top - 6 - h)}px`
}

function hide(el: HTMLElement | null) {
  if (el?.matches(':popover-open')) {
    el.hidePopover()
  }
}
