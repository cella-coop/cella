-- cella 0.17.0 to 0.18.0: every key names its algorithm. A signer names
-- the algorithm it signs in, `cella.signer.algorithm`, and no longer
-- holds its key to 32 bytes; a receipt keeps the algorithm its device signed
-- on, `cella.receipt.alg`, which `cella.verify_log` verifies its
-- signature by, and hashes the device's key and the signature each after
-- its length. Every key and receipt before 0.18.0 is Ed25519, the one
-- algorithm signed in before it, and is named so. Until launch a log is
-- rebuilt, never upgraded, so a receipt hashed before 0.18.0 is not kept
-- verifying. `ALTER EXTENSION cella UPDATE` runs it, with the 0.18.0
-- library loaded.

ALTER TABLE cella.signer
    DROP CONSTRAINT signer_public_check,
    ADD COLUMN algorithm text NOT NULL DEFAULT 'ed25519' CHECK (algorithm ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE cella.signer ALTER COLUMN algorithm DROP DEFAULT;

ALTER TABLE cella.receipt
    ADD COLUMN alg text NOT NULL DEFAULT 'ed25519' CHECK (alg IN ('ed25519', 'p256'));
ALTER TABLE cella.receipt ALTER COLUMN alg DROP DEFAULT;
GRANT SELECT (alg) ON cella.receipt TO PUBLIC;
