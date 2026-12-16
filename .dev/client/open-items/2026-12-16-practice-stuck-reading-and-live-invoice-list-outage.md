# 2026-12-16, ASK, practice exercises broken plus a live Incoming Invoices outage

Source: conversation/2026-12-16-1730-client.md (Lea/Nicole via Fabian: "die Gesellschaft wird nicht
geladen", "Übung 3 lädt gar nicht") and the BugHerd task filed the same day (project 546705, task
#3, Ayla: "Receipt upload stalls before proceeding to the next step")
Status: done

Four distinct findings, from one session's investigation (see D-017 for the live-outage decision
record):

1. **Practice invoice upload ("process-an-invoice" exercise) stuck forever on "Beleg wird
   gelesen".** Root cause: the Hub's practice upload writes a real `intake_channel = 'upload'` row
   and waits for the real AI pipeline to fill in `extracted`, but book-keeping's own upload-channel
   reader (`receipt_store.py`) deliberately skips every `is_demo = true` row, by design, so
   `extracted` would never be set. Fixed in `src/lib/api/invoice-upload.functions.ts`: the practice
   sample upload now writes a scripted `extracted` result (and the wrong gross total the lesson is
   built around) directly, instead of waiting on a pipeline that will never touch it.
2. **The "when-does-it-stop" exercise's three documents, same symptom.** Same root cause, confirmed
   live the `seed_stop_cases_practice_data()` function's deployed version differs from this repo's
   own schema file (`intake_channel` is `'upload'` live, `'manual'` in the committed file -- drift,
   not re-chased further here). Fixed in `supabase/schema/0011_functions.sql`: all three documents
   (STOP-IBAN-1, STOP-AI-1, STOP-FLYER-1) now get a scripted `extracted` written on both the insert
   and the reset/update path.
3. **The real, live Incoming Invoices screen was fully unloadable** (not a practice-mode problem):
   `v_documents_list` was missing an `is_direct_debit` computed column the frontend filters on.
   Fixed and applied live -- see [[D-017-v_documents_list-missing-is_direct_debit-column]].
4. **Exercise 3 ("Übung 3", the commission-deal task) not loading at all.** Diagnosed as a
   downstream consequence, not a separate issue: every onboarding-tour page blanks itself whenever a
   global `activeTaskId` session flag is non-null, and exercises 1/2 being permanently stuck meant
   the user never cleanly finished or exited them, leaving that flag stuck. Should resolve itself
   once a user can actually complete/exit tasks 1 and 2 after fix #1/#2 ship -- not independently
   fixed, worth confirming with Lea/Ayla rather than assuming.

Not investigated (explicitly out of scope, per instruction): Nicole and Robin's Microsoft/SharePoint
folder access problem -- confirmed Hub-side permissions are fine for both accounts; the blocker is
on the Microsoft 365 side itself.

Shipped: #1 and #2 via `src/lib/api/invoice-upload.functions.ts` and
`supabase/schema/0011_functions.sql` on `dev`, merge into `van-oepen` pending. #3 applied directly
to production (`supabase/migrations/20261216190000_v_documents_list_is_direct_debit_column.sql`),
confirmed live in the browser. #4 not independently actioned.
