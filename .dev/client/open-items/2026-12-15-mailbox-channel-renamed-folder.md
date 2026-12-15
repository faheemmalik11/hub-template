# 2026-12-15, ASK, mailbox channel down since 14 Dec 18:00 -- what's the error, was anything lost

Source: conversation/2026-12-15-0900-client.md, Fabian's point 1
Status: done

`pipeline_runs` showed `email_imap` failing on every run since 2026-12-14 18:00 (6 runs), `note`
empty. Fabian's priority question: were messages skipped, or marked read and lost.

Root cause (confirmed via the run's own `folders_skipped` error, book-keeping's IMAP client code,
and a live, read-only `.folders()` LIST check using the sanctioned `bootstrap` read path -- no
message ever opened, no credential printed): the one `role: source` folder, `INBOX.Ablage
OneDrive`, was renamed on the mail server itself to `INBOX.Rechnungen_Ablage OneDrive` sometime
between 16:00 and 18:00 on 14 Dec. Not a Microsoft Graph permission issue (Lea's 7 Dec question)
-- this channel is plain IMAP against the client's webgo server, unrelated to Graph scopes, and the
error text ("mailbox doesn't exist") is the wrong shape for a permission revocation anyway.

Answer to the priority question: nothing was lost and nothing was skipped. Every failed run shows
`processed_count: 0` and empty `folders_read` -- the IMAP `SELECT`/`EXAMINE` on the folder fails
before any message can be fetched or flagged `\Seen`, so no message was ever touched. The full
folder is re-scanned on the next successful run; `imported_items` already filters out anything
previously seen, so nothing is bookmark-skipped either.

Fixed via the Hub's own "Belegquellen & Ablage" screen (`/inbox`): updated the E-Mail source's
"Liest aus" folder from the stale `INBOX.Ablage OneDrive` to `INBOX.Rechnungen_Ablage OneDrive`.
Verified live: the next scheduled run (08:00 UTC, 15 Dec) completed with `status: ok`, 0 failures.
