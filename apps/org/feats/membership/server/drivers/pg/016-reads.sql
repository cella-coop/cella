-- A person reads their own membership, invitation and links whatever they
-- hold, beside core's row-level policy, which reads every other by its
-- owning circle. Their links they read so an invitation's take-up, signed
-- by the device it enrols, which reads as its reader since the notary's
-- keyring does not yet hold that device, finds the link it was sent.
CREATE POLICY own ON membership.member FOR SELECT TO cella_app USING (address = cella.reader());
CREATE POLICY own ON membership.invitation FOR SELECT TO cella_app USING (member = cella.reader());
CREATE POLICY own ON membership.link FOR SELECT TO cella_app USING (member = cella.reader());
