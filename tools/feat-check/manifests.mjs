// A manifest smol-toml cannot read is refused by its path, whatever read
// it: the last rule, once every other has read what it reads.

import { flaws } from '../repo.mjs'

export default function manifests({ repo }) {
  return flaws(repo)
}
