-- The notary at 0.16.0: the log keeps each entry's versions, the notary
-- stamping an entry of an op with the version of each domain event its
-- slices register in `cella.event_version`. A database made before it is
-- upgraded in place. Only a superuser's migration registers a version.
ALTER EXTENSION cella UPDATE;
