-- A rule's adoption copies the returns terms it marks, an effect citing
-- it.
SELECT cella.lets_follow('motion:policy:adopt', 'returns:terms:adopt', 'motion-returns');
