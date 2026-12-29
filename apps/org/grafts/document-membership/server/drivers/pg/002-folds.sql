-- How each action of document-membership applies to the state before it
-- (architecture/commands.md, "Folds").

-- document-membership:version:read: the member's reading of the version,
-- on the entry's day; one marked already keeps its first day, as its
-- handler keeps it.
CREATE FUNCTION document_membership.fold_read(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO document_membership.reading (version, member, read)
  VALUES (fold_read.entry -> 'payload' ->> 'version', fold_read.entry -> 'payload' ->> 'member', (fold_read.entry ->> 'date')::date)
  ON CONFLICT (version, member) DO NOTHING;
END;

SELECT cella.lets_fold('document-membership:version:read', 1, 'document_membership.fold_read(jsonb)', 'document-membership');

-- The version of its own domain event its fold makes of an entry,
-- `read`, which the notary stamps on each entry of the op and its evolve
-- makes (architecture/record-changes.md, "Domain events over time";
-- shared/models/evolve.ts).
SELECT cella.lets_version('document-membership:version:read', 'read', 1);
