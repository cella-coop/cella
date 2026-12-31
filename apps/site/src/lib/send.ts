// How the site's forms send (index.md, the forms): each posts itself to
// its endpoint in the page, so the page stays put, and says what came of
// it from its `template[data-done]` or `template[data-failed]`. A form
// with no endpoint, as in the dev server, sends nothing and only says
// what it would. A form marked `data-held` also sends `held`, the
// seconds it was open, by which its endpoint tells a person from a bot.
// Outside production a form sends nothing to an address outside
// cella.coop (index.md, the forms).
export function wire(selector: string) {
  const opened = performance.now()
  // production is what the release says, never guessed from a host name
  const production = import.meta.env.PUBLIC_SITE_SCOPE === 'production'
  for (const form of document.querySelectorAll<HTMLFormElement>(selector)) {
    const said = form.querySelector<HTMLElement>('[role=status]')!
    const say = (which: 'done' | 'failed', text?: string) => {
      said.textContent = text ?? form.querySelector<HTMLTemplateElement>(`template[data-${which}]`)!.content.textContent
      said.dataset.state = which
      said.hidden = false
    }
    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      const endpoint = form.dataset.endpoint
      form.dataset.busy = ''
      try {
        if (endpoint) {
          // URL-encoded, as an HTML form posts and every endpoint reads
          const body = new URLSearchParams([...new FormData(form)].map(([k, v]) => [k, String(v)]))
          if (form.hasAttribute('data-held')) {
            body.set('held', String(Math.round((performance.now() - opened) / 1000)))
          }
          const addresses = [...form.querySelectorAll<HTMLInputElement>('input[type=email]')].map((i) => i.value)
          await send(endpoint, body, addresses, production)
        }
        form.reset()
        say('done')
      } catch (err) {
        if (err instanceof Refused) {
          console.error(err.message)
          say('failed', err.message)
        } else {
          say('failed')
        }
      } finally {
        delete form.dataset.busy
      }
    })
  }
}

/** The one domain a build outside production may send to: a test sign-up
 * sends real mail, so it goes to an address such as hello+test@cella.coop. */
export const TESTED = 'cella.coop'

/** A send refused before it leaves, its message the rule and the fix. */
export class Refused extends Error {}

/** Posts `body` to `endpoint` by `transport`, unless the build is not
 * production and one of `addresses` is outside cella.coop: then nothing
 * leaves, and it throws `Refused` naming the address. */
export async function send(endpoint: string, body: URLSearchParams, addresses: string[], production: boolean, transport: typeof fetch = fetch) {
  const outside = production ? [] : addresses.filter((a) => domain(a) !== TESTED)
  if (outside.length > 0) {
    throw new Refused(
      `outside production the site sends no mail to an address outside ${TESTED}, and ${outside.join(', ')} is: use an address such as hello+test@${TESTED}`,
    )
  }
  const res = await transport(endpoint, { method: 'POST', body })
  if (!res.ok) {
    throw new Error(String(res.status))
  }
}

/** An address's domain, after its last `@`, lower-cased; none without one. */
const domain = (address: string) => {
  const a = address.trim().toLowerCase()
  const at = a.lastIndexOf('@')
  return at < 0 ? '' : a.slice(at + 1)
}
