-- Lists an action of another feat's as giving a member's stance, whose
-- power is a stance's, `vote`, which the motion's procedure gives the
-- seats on its roll: a ballot a graft takes in its place, which its
-- reaction gives as the member's stance. A graft's migration calls it,
-- and never inserts into motion.stance_power itself.
CREATE FUNCTION motion.register_stance(action text, owner text) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO motion.stance_power (op, power, owner) VALUES (register_stance.action, 'vote', register_stance.owner);
END;

REVOKE EXECUTE ON FUNCTION motion.register_stance(text, text) FROM PUBLIC;
