// The weights `Icon` draws Phosphor's icons in, and no other: duotone, the
// shell's, regular where a mark is small or plain, and fill for a mark
// that must stand out. The web shell's build keeps only these of the six
// each Phosphor icon holds (`vite.config.ts`), so a weight added here is
// drawn, and one drawn without being named here is an empty mark.
export const weights = ['regular', 'fill', 'duotone'] as const

export type Weight = (typeof weights)[number]
