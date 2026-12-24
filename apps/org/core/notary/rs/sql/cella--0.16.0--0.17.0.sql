-- cella 0.16.0 to 0.17.0: a write commits only rows of the slices its
-- entries span. The org core registers the one function naming the
-- schemas an entry may write in `cella.span`, and at commit the notary
-- refuses a row a begun write changed in any other state table, naming
-- the table. The trigger counts each row by its table's schema.
-- `ALTER EXTENSION cella UPDATE` runs it, with the 0.17.0 library loaded.

CREATE TABLE cella.span (
    one boolean PRIMARY KEY DEFAULT true CHECK (one),
    fn regprocedure NOT NULL,
    owner text NOT NULL
);
REVOKE ALL ON cella.span FROM PUBLIC;
GRANT SELECT ON cella.span TO PUBLIC;
SELECT pg_catalog.pg_extension_config_dump('cella.span', '');
