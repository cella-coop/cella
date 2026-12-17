import { offer } from '@cella/org-ui'
import Define from './Define.svelte'

// What another slice's client may use of field: the form that defines a
// field on a record's kind, which a feat with a field socket mounts on
// its records' pages, a plug field offers, its component field's own.
export const define = offer(Define, 'Define a field')
