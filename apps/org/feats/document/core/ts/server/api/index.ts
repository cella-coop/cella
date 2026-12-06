// The feat's public writes, POST /api/document/<op> once the server exists,
// the draft's reader, its reads, and its slice, which the shell mounts.
export { create, creating, edit, version, comment, adopt, generate, generating, draft, merged } from './writes.ts'
export { slug } from '../handlers/create.ts'
export { snapshot } from '../handlers/loro.ts'
export { document, documents, shown } from '../drivers/pg/document.ts'
export { against } from '../drivers/pg/replay.ts'
export { slice } from './slice.ts'
