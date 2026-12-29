// A feat's jurisdiction data for one country, keyed by level
// (architecture/locales.md, "Jurisdictions in the feats"): the country, by its
// ISO 3166-1 code, whole in the feat's shape; a state or province by its
// ISO 3166-2 code, and a locality by its law's name after its state's or
// its country's code and a slash, each setting only what it changes of
// the level above. The registry merges the levels a coop's record names,
// the most specific winning.

// What a level below the country may set: any part of the shape, an
// object's keys each its own, any other value whole.
export type Partly<T> = T extends readonly unknown[] ? T : T extends object ? { [K in keyof T]?: Partly<T[K]> } : T

export type Levels<Country extends string, T> = { [K in Country]: T } & { [level: string]: Partly<T> }
