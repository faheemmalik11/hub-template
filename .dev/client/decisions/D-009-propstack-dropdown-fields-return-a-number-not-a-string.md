# D-009, 2026-11-30, PropStack Dropdown/Nutzer-Dropdown custom fields return a number, not a string

Decision: `customField()` in `src/lib/crm/propstack.ts` coerces a numeric custom-field value to a
string before passing it to `text()`; a new `customFieldNumber()` reads it directly where a
number is what's actually wanted. `commissionShareModel()` now maps from the numeric value (10 /
50) instead of a string label that never actually arrives.
Why: confirmed live, not assumed -- wrote real test values to the four already-defined
"Provisionsbeteiligung" custom fields on a real property (Richard-Wagner-Straße 4) via a
temporary test Edge Function (deployed, used, then deleted), since none of these fields are
placed anywhere in PropStack's own property-page layout and can't be entered through its UI at
all. Before the fix, all four synced columns stayed silently null: `text()` throws when called on
a number (`value?.trim()` is not a function on a number), which aborted that one unit's row
inside `toSyncedProperty()`'s object-literal evaluation; the failure was invisible because the
error only interrupts that unit's fields quietly rather than surfacing anywhere. Also found the
dropdown's raw value is the leading number parsed out of the option's own label text
("10 % ohne Kostenabzug" -> 10), not the label string the old lookup table was matching against,
which would have mismatched even once the crash was fixed. Verified fixed against the same real
property: all four columns now populate correctly, confirmed by direct re-sync and a regression
test (`propstack.test.ts`) reproducing the exact numeric shape. Test values removed afterward and
confirmed cleared by a second sync; the real `referrer_contact_external_id` value on that same
property was left untouched throughout.
Source: .dev/client/history/sessions/2026-11/2026-11-30-no-precedent-for-realised-price-writeback.md
