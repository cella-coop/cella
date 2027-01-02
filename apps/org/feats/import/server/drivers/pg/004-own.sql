-- import:run:record makes an import's run, its actor's, so it registers
-- its record as its actor's own (`circle.lets_actor_own`), as
-- tools/whose.mjs lists it.
SELECT circle.lets_actor_own('import:run:record', 'import');
