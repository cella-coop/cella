-- cella 0.19.0 to 0.20.0: the scope signs its chain's head. Every
-- `cella.head_every` entries (1,000 unset) the notary signs the hash of
-- the entry it has reached with the key in office, in Ed25519 and in
-- ML-DSA-65, each from a seed of its own in the key file, a row per
-- signature in `cella.signed_head`, named by its algorithm; a signer's
-- keys beside its own are kept in `cella.signer_key` the first time each
-- signs. Both sit beside the log and outside every entry's hash, so no
-- entry changes: a log before 0.20.0 holds no head, and its first is the
-- first multiple of `cella.head_every` it reaches after. `ALTER EXTENSION
-- cella UPDATE` runs it, with the 0.20.0 library loaded.

CREATE TABLE cella.signer_key (
    signer integer NOT NULL REFERENCES cella.signer,
    alg text NOT NULL CHECK (alg ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    public bytea NOT NULL,
    PRIMARY KEY (signer, alg)
);
CREATE TABLE cella.signed_head (
    n bigint NOT NULL REFERENCES cella.log,
    alg text NOT NULL CHECK (alg ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    key integer NOT NULL REFERENCES cella.signer,
    sig bytea NOT NULL,
    PRIMARY KEY (n, alg)
);
REVOKE ALL ON cella.signer_key, cella.signed_head FROM PUBLIC;
GRANT SELECT ON cella.signer_key, cella.signed_head TO PUBLIC;
SELECT pg_catalog.pg_extension_config_dump('cella.signer_key', '');
SELECT pg_catalog.pg_extension_config_dump('cella.signed_head', '');
