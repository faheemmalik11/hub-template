# 2026-12-11, QUESTION, no real document currently available to prove filing end to end

Source: found while looking for a real document to test acceptance item #1 (filing), section 1 of
conversation/2026-12-11-1404-client-briefing-faheem-11dez2026.md, and Fabian's 10 December message
point 1
Status: new

Every currently unfiled document (13 of them) already carries `private_hold = true` and
`assignment_source = 'private'`, set by book-keeping's own pipeline on its one real run for each.
This is book-keeping working as designed: a document with no company and a private-list name on it
is correctly held back from both Lexware (`lexoffice-document-push` excludes `private_hold = true`
unconditionally) and filing (`incoming-document-filing` refuses a private document explicitly).
Confirmed directly against the live documents (`created_at = updated_at`, no history rows --
untouched since their one real run). Nothing wrong here, nothing for Fabian to decide about these
13 specifically.

The practical effect: the real backlog that is both unfiled and not private-held is exhausted right
now (everything else is either filed, already synced, or correctly private-held). There is no real
document available today to run the filing acceptance test against, or to test duplicate-check
causes 1/2 against (see `2026-12-11-fix-lexware-duplicate-and-contact-matching.md`).

Acceptance (once a candidate exists): a newly arrived document is filed under the existing
hyphenated folder; `storage_path` and `filed_at` are set; no new folder appears. Next step is
unchanged from Fabian's own 10 December message: wait for a new real document to arrive through the
channel, or ask him to point to one directly.
