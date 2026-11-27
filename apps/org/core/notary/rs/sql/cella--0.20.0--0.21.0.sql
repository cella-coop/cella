-- cella 0.20.0 to 0.21.0: an import's batch, appended in one go
-- (`cella.begin_import`, `cella.submit_import`), each entry signed by its
-- import key and carrying its provenance, and the notary's trigger, which
-- keeps an import's state to the slices its batch writes. `ALTER EXTENSION
-- cella UPDATE` runs it; it adds two functions alone, and the trigger
-- keeps its symbol.

CREATE FUNCTION cella.begin_import(
	"key" bytea,
	"source" TEXT,
	"slices" TEXT[]
) RETURNS bigint
STRICT VOLATILE
LANGUAGE c
AS 'MODULE_PATHNAME', 'begin_import_wrapper';

CREATE FUNCTION cella.submit_import(
	"batch" jsonb
) RETURNS TABLE (
	"verdict" bigint,
	"state" TEXT,
	"reason" TEXT
)
STRICT VOLATILE SECURITY DEFINER
SET search_path TO pg_catalog, pg_temp
LANGUAGE c
AS 'MODULE_PATHNAME', 'submit_import_wrapper';
