# 2026-11-30, ASK, build the seven PropStack fields

`referrer_contact` built, tested both match paths, deployed and live (30 Nov). The other four
(`referrer_tier`, `commission_share_user`, `commission_share_model`, `handover_bonus_user`) sync
correctly (a real sync issue found and corrected along the way) but are not wired into who actually
gets paid. Update, 1 Dec: the client answered five of the six open sub-questions today (only the
two-referrer case, Q3, is still open, cost only). Still genuinely blocked on the other half:
checked live 1 Dec, all four fields are still null on every property, nobody has created the
PropStack field definitions yet. Nobody has actually said whose job that is, Fabian never named
a person for it; an earlier session assumed it was the same person checked for the Living Immo
question, which was never said either. See
`.dev/client/plans/features/propstack-seven-fields.md` for what is buildable now versus what
still waits on the field definitions existing.
Source: .dev/client/conversation/2026-11-30-1653-client.md,
.dev/client/conversation/2026-12-01-1205-client.md
Status: new
