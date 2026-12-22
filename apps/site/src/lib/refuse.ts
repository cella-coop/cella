// What a build says when a page places something wrongly (index.md, the
// layout): each names what is wrong, where, and what would fix it.
import { diagrams } from '@cella/diagrams'

const known = () => Object.keys(diagrams).join(', ')

export const refuse = {
  plateless: (where: string) => new Error(`the ${where} needs a diagram, one of ${known()}, or a Phosphor icon: write diagram="…" or icon="…"`),
  twoPlates: (where: string) => new Error(`the ${where} names a diagram and an icon: keep one`),
  photoOnBand: (where: string, photo: string) => new Error(`the ${where} has a photo, but a band holds a diagram or an icon: drop photo="${photo}"`),
  iconOffBand: (where: string) => new Error(`the ${where} names an icon, which only a band holds: make it a <Band>, or drop icon`),
  photoAndDiagram: (where: string, photo: string) => new Error(`the ${where} names a photo and a diagram, and holds one figure: drop photo="${photo}" or the diagram`),
  unknownDiagram: (where: string, name: string) => new Error(`the ${where} names the diagram "${name}", which is not one of ${known()}`),
  unknownPhoto: (where: string, photo: string) => new Error(`the ${where} names the photo "${photo}", which is not in src/photos/`),
  headless: (where: string) => new Error(`the ${where} needs a heading, which only a quote may go without: write heading="…"`),
  unlistedInNav: (hrefs: string[]) => new Error(`site.toml's nav links ${hrefs.join(', ')}, unlisted: take the link out of nav, or drop unlisted from the page`),
}

const SENDS: Record<string, string> = {
  signup: 'PUBLIC_SIGNUP_URL, PUBLIC_SIGNUP_LIST and PUBLIC_PILOT_LIST',
  contact: 'PUBLIC_CONTACT_URL',
}

/** A form placed on a page needs its words, `[signup]` or `[contact]` in
 * site.toml. */
/** A page that places the email address needs it, `email` in site.toml. */
export function addressed(email: string | undefined): string {
  if (!email) {
    throw new Error(`a page places the email address, but site.toml has no email: write email = "…" there, or take <Email /> out of the page`)
  }
  return email
}

export function worded<T>(form: string, text: T | undefined): T {
  if (!text) {
    throw new Error(`a page places the ${form} form, but site.toml has no [${form}]: write its words there, or take the form out of the page`)
  }
  return text
}

/** A release refuses a form that posts nowhere, which in the dev server
 * only says what it would send, and would tell a visitor it had sent. */
export function nowhere(form: string, sends: unknown) {
  if (!import.meta.env.DEV && process.env.CELLA_SITE_RELEASE === '1' && !sends) {
    throw new Error(`the ${form} form posts nowhere: set ${SENDS[form]} for the release, or take the form out of the page`)
  }
}

/** How an error names a section: its kind and its heading. */
export const where = (kind: string, heading: string) => `${kind} "${heading}"`

/** What an unlisted page asks of search engines. */
export const NOINDEX = 'noindex, nofollow'
