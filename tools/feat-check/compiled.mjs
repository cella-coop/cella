// Every slice's calls take and return arrays (tools/calls.mjs), every
// slice's forms declare their fields (tools/forms.mjs), and every domain
// event carries a version, frozen once written (tools/events.mjs); the
// compiler they read them by is the npm install's, as the SQL's parser
// is, so `--no-sql` passes over them.

import { check as plural } from '../calls.mjs'
import { check as formsDeclared } from '../forms.mjs'
import { check as versioned } from '../events.mjs'

export default async function compiled({ repo, sql }) {
  if (!sql) {
    return { errors: [], tally: {} }
  }
  const called = await plural(repo)
  const formed = await formsDeclared(repo)
  const events = versioned(repo)
  return { errors: [...called.errors, ...formed.errors, ...events.errors], tally: { called: called.held, formed: formed.held, events: events.count } }
}
