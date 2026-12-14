// The presentational block components a body draws, styled wholly by
// `Blocks`: structure and classes, no editing behaviour, which core
// body (or any slice keeping a body) attaches, binding each one's text
// and controls to its own state. Namespaced here since `Heading`,
// among them, would otherwise collide with the panel's own.
export { default as Paragraph } from './Paragraph.svelte'
export { default as Heading } from './Heading.svelte'
export { default as Quote } from './Quote.svelte'
export { default as List } from './List.svelte'
export { default as Item } from './Item.svelte'
export { default as Todo } from './Todo.svelte'
export { default as Code } from './Code.svelte'
export { default as Divider } from './Divider.svelte'
export { default as Embed } from './Embed.svelte'
export { default as Unknown } from './Unknown.svelte'
export { default as Pick } from './Pick.svelte'
export { default as Kind } from './Kind.svelte'
// A block's own chrome, shared by the editor's draggable rows and the
// reader's plain ones: `Block` (`.block`), `Line` (`.line`, the grip and
// the `Body`) and `Children` (`.children`, nested one step under it).
export { default as Block } from './Block.svelte'
export { default as Line } from './Line.svelte'
export { default as Body } from './Body.svelte'
export { default as Children } from './Children.svelte'
// A block's text: `Editable`, the editor's contenteditable surface,
// drawing no content of its own, and `Text`, the reader's own runs.
export { default as Editable } from './Editable.svelte'
export { default as Text } from './Text.svelte'
