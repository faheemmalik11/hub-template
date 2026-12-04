# D-007, 2026-11-30, Living Immo has no precedent for the realised-price write-back

Decision: the original reason to check Living Immo's own approach before building the
realised-price PropStack write-back no longer applies.
Why: `living-immo-hub`'s code was read directly; none of its 10 PropStack custom-field
write-back call sites write a price, and no price-related custom field constant exists in its
code at all. The write-back mechanism (`updateUnitCustomFields`) is already live and proven in
this Hub, and creating a new PropStack custom field needed no outside input either, for four
other fields this session.
Source: .dev/client/history/sessions/2026-11/2026-11-30-no-precedent-for-realised-price-writeback.md
