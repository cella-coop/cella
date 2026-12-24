import { command, plural, single, type FormFields, type Slice } from '@cella/org-db'
import { devices } from '@cella/org-person/api'
import { attach, attached, attachments } from '@cella/org-blob/api'
import { memberRef } from '../../shared/models/member.ts'
import { acceptMember, eraseMember, inviteMember, linkMember, withdrawMember } from './writes.ts'
import { first, invitation, links, member, memberships } from '../drivers/pg/member.ts'
import { inbox } from '../drivers/pg/inbox.ts'
import { judge, may } from '../drivers/pg/seat.ts'
import { members as importing } from './imports.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'

// What each form on a person's page reads: an invitation its address,
// name and the link's digest, a new link its digest, a filed record its
// file, and a withdrawal and an erasure none, their record the member.
const invited = { address: { kind: 'text', required: true }, name: { kind: 'text', required: true }, link: { kind: 'text' } } as const satisfies FormFields
const linked = { link: { kind: 'text', required: true } } as const satisfies FormFields
const filed = { record: { kind: 'file', required: true } } as const satisfies FormFields
const recorded = {} as const satisfies FormFields

// The feat's server side as the shell mounts it, on core's
// collections: on each person the membership they hold, an invitation
// with its link as the people collection's New form, and on a person's
// page their membership, whether they have taken up their invitation, and
// a new link while they have not. Taking it up is the link's page's, in
// the shell, which reaches it through `joins`. A member files their own
// records and withdraws from their own page, and once they have left
// erases their data there, by their right. Admission, suspension and exclusion are decided,
// carried out when their motion closes. In the inbox, the acting
// person's invitation while they are invited; and members imported from
// another tool's list, each invited, to be given a link from their page.
// Whether a person holds a power over a circle's records, which a live
// body's session asks as its peers edit, is the seats' mandates', `may`;
// and why the reader may not make the writes a page offers, before they
// make them, circle-person's judgement, `judges`.
export const slice: Slice = {
  name: 'membership',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: [
    'membership:member:admit',
    'membership:member:apply',
    'membership:member:exclude',
    'membership:member:found',
    'membership:member:reinstate',
    'membership:member:suspend',
    'membership:member:withdraw',
  ],
  queries: { ...contract, ...queries },
  imports: { members: importing },
  joins: { op: 'membership:member:accept', invited: invitation, accept: single(acceptMember) },
  // A member, by the Ref their records on file are tied to, read as the
  // viewer.
  records: { members: member },
  may,
  judges: judge,
  extends: {
    people: {
      list: memberships,
      // The member as their viewer reads them, and only then their records
      // on file, read behind that read.
      item: async (db, address, actor) => {
        const m = await member(db, address)
        return {
          member: m,
          first: await first(db, address),
          links: await links(db, address),
          devices: await devices(db, address),
          attachments: m ? await attachments(db, memberRef(address)) : [],
          own: actor === address,
        }
      },
      actions: {
        invite: plural(
          'membership:member:invite',
          (form) => ({ address: form.get('address').trim(), name: form.get('name').trim(), link: form.get('link') || undefined }),
          inviteMember,
          invited,
        ),
        link: plural('membership:member:link', (form, id) => ({ member: id ?? '', link: form.get('link') }), linkMember, linked),
        withdraw: plural('membership:member:withdraw', (_form, id) => ({ member: id ?? '' }), withdrawMember, recorded),
        erase: plural('membership:member:erase', (_form, id) => ({ member: id ?? '' }), eraseMember, recorded),
        // A record of a member's own filed on their record, by core blob's
        // own command through the member's attachments socket.
        file: plural('blob:attachment:attach', (form, id) => attached(form, 'record', memberRef(id ?? '')), attach, filed),
      },
    },
    inbox: { rows: inbox },
  },
}
