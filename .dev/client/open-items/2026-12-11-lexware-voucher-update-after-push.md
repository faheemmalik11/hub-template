# 2026-12-11, ASK, update a pushed Lexware voucher later instead of leaving the note permanent

Source: this session's own research, prompted by the briefing section 2 payment-method question
(conversation/2026-12-11-1404-client-briefing-faheem-11dez2026.md)
Status: deferred

Checked directly against Lexware's own documentation (raw page source, not a summary): the
voucher resource supports `PUT {resourceurl}/v1/vouchers/{id}` to update an existing voucher
after creation, including fields like the note/remark. The one restriction: a voucher in
`voucherStatus: unchecked` cannot be updated via the API at all except the one allowed
transition from `unchecked` to `open`; a voucher already `open` can be updated.

Checked our own code: `lexoffice-document-push/index.ts:626` sets
`voucherStatus: open ? "open" : "unchecked"`, where `open` comes from `hasConfidentFigures(doc)`.
A normal confident push (the common case) goes in as `open`, so it is eligible for a later PUT.
Nothing in `lexoffice-client.ts` or anywhere else in this codebase currently calls PUT on a
voucher; today a voucher's note is write-once in practice even though Lexware itself would allow
a correction.

This matters for the payment-method decision in section 2 (option a: leave the payment method out
of the posting text when unknown): going with option (a) does not permanently lose the chance to
add it later. If a document's real payment method becomes known after the push (set by hand on the
document, or some future source), a Lexware voucher still in `open` status could, in principle, be
updated in place via PUT to add it to the note.

**Not building this now.** Flagging it as a real future feature: a small job/action that re-sends
the posting text to Lexware via PUT when a document's `payment_method` changes after it already has
an `accounting_external_id`. Needs its own design (which field changes trigger it, whether to also
guard on `voucherStatus` still being `open`, how to surface a failure if the voucher moved out of
`open` in the meantime) before it's worth building.

Why deferred: section 2's immediate decision (leave it out vs. block) does not depend on this --
either way nothing needs building right now. Revisit once option (a) has shipped and there is a
real backlog of documents whose payment method became known after the fact, or if accuracy of
historical posting text becomes something the bookkeeper or tax firm actually asks for.
