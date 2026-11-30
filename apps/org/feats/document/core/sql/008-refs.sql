-- The document's Refs (architecture.md, "Embeds"): a document is a kind
-- of record a Ref may name, and its draft's embeds are its Refs in the
-- role `embeds`, which every edit restates, so the reference index knows
-- where each record is embedded and its Linked from says so.
SELECT cella.lets_refer('documents', 'document');
SELECT cella.lets_ref('documents', 'embeds', 'embeds it', 'document');
