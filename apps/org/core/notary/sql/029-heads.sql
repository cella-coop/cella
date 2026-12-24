-- The notary at 0.20.0: every `cella.head_every` entries the scope signs
-- its chain's head in Ed25519 and ML-DSA-65, beside the log and outside
-- every entry's hash. A database made before it is upgraded in place.
ALTER EXTENSION cella UPDATE;
