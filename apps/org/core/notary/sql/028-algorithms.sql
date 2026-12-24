-- The notary at 0.18.0: every key names its algorithm, a signer's in
-- `cella.signer` and a device's in the receipt that keeps its signature,
-- and a receipt hashes its device's key and signature by their lengths.
-- A database made before it is upgraded in place.
ALTER EXTENSION cella UPDATE;
