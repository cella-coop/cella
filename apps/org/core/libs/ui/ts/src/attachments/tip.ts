// A tooltip in the top layer, kept inside the window: the popover its
// button names by `aria-describedby`, or by `aria-labelledby` where it is
// the button's name, shown as the pointer rests on the
// button or the keyboard focuses it, hidden by Escape, a pointer leaving
// or the button losing focus. The app's one way to put a sentence behind
// an icon, never a native `title`; spread on the button (`{...tipped}`),
// so its handlers are bound with it. Never an attachment on the popover:
// one on a tooltip drawn after its page was seen never to run (Svelte's
// async mode appears to defer its effect, which never then runs), so the
// tooltip never showed. Opens below its button, flipped above where
// there is no room left under it, as a trigger near the viewport's own
// foot (a demo's banner) needs.
export const tipped = handlers((button) => button.ownerDocument.getElementById(button.getAttribute('aria-describedby') ?? button.getAttribute('aria-labelledby') ?? ''))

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
