-- The file feat's analytical contract: how many files each class keeps and
-- their size, its blob's. A file is personal data whole, so only these sums
-- are shared; the view reads each blob as its owner, past the policy that
-- lets the app read none, and shares no blob's particulars.
CREATE VIEW file.classes AS
SELECT f.class, count(*)::bigint AS files, coalesce(sum(b.size), 0)::bigint AS bytes
FROM file.file f
LEFT JOIN blob.blob b ON b.id = f.blob
GROUP BY f.class;
COMMENT ON VIEW file.classes IS 'audience: shared by class';

COMMENT ON COLUMN file.classes.class IS 'not personal: a retention class, which opens files to a power, not to a person';
