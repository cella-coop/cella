import { socket } from '@cella/org-ui/models'

// The panels of a worker's Work tab, which plugins fill from their own
// feats: each plug drawn with the person's address and its owner's own
// part of the page, what the owner serves on core's people, its type the
// owner's (architecture/plugins.md, "How a plugin acts").
export const panels = socket<{ person: string; data: any }>('employment', 'panels')
