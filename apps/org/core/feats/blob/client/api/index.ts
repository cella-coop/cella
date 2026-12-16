import { offer } from '@cella/org-ui'
import Attachments from './Attachments.svelte'

// What another slice's client may use of blob: the attachments socket's
// block a record's page mounts in its tabs, a plug blob offers, its
// component blob's own.
export const attachments = offer(Attachments, 'Attachments')
