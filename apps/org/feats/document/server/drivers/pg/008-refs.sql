-- The document's Refs (architecture/shells.md, "Embeds"): a document is a kind
-- of record a Ref may name, and its draft's embeds are its Refs in the
-- role `embeds`, which every edit restates, so the reference index knows
-- where each record is embedded and its Linked from says so.
SELECT cella.lets_refer('documents', 'document');

-- The Refs of the documents a founding carries in, in the role `embeds`,
-- read from its carried rows: each carried document embedding any, by
-- its `embeds`, in the order of its id.
CREATE FUNCTION document.carried_embeds(carried jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE
BEGIN ATOMIC
  SELECT coalesce(jsonb_agg(jsonb_build_object('from', 'documents/' || (r.e ->> 'id'), 'role', 'embeds', 'to', r.e -> 'embeds')
                            ORDER BY r.e ->> 'id' COLLATE "C"), '[]')
  FROM jsonb_array_elements(carried -> 'tables') t(e)
  CROSS JOIN LATERAL jsonb_array_elements(t.e -> 'rows') r(e)
  WHERE t.e ->> 'table' = 'document.document' AND jsonb_array_length(r.e -> 'embeds') > 0;
END;

SELECT cella.lets_ref('documents', 'embeds', 'embeds it', 'document', 'document.carried_embeds(jsonb)');
