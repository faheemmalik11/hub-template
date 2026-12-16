# 2026-12-15, ASK, edit panel silently discards unsaved changes

Source: conversation/2026-12-15-0900-client.md, Fabian's point 3 ("a save that did nothing")
Status: done

Fabian reported: on the company screen, switching the SharePoint site, picking a filing folder,
then clicking Save sometimes closed the panel with no error and nothing written; repeating the
same steps saved correctly the second time.

Investigated: the save mechanism itself (mutation, RLS, DB triggers) is sound and was confirmed
working via live testing. The actual cause is a UX gap, not a save-logic problem --
`<Sheet open={edit} onOpenChange={(o) => (o ? undefined : cancel())}>` (and the identical
`<Dialog ...>` pattern on the supplier edit screen) called `cancel()` -- discarding the in-progress
form state with zero confirmation and zero feedback -- on ANY close trigger: pressing Escape,
clicking anywhere outside the panel, or the small corner "X", not only the explicit Cancel button.
A stray click just outside the panel while reaching for "Save" reproduces Fabian's exact report:
no error, panel closes, nothing written.

Fixed: added `src/components/records/discard-changes-dialog.tsx`, a themed `AlertDialog`
("Discard changes?") reusing the existing generic `common.unsavedChanges.*` i18n keys (already
used by `useUnsavedChangesGuard` for route-navigation). Both `companies/$id.tsx` and
`suppliers/$id.tsx` now gate the Sheet/Dialog's `onOpenChange` on `isDirty`/`hatChanges`: closing
with unsaved changes prompts "Keep editing" / "Discard changes" instead of closing silently. The
explicit Cancel button still closes immediately (a deliberate action, not an accidental one).

Verified live (local dev server against the real database, no data written): on both screens,
Escape/outside-click with unsaved changes now shows the confirmation dialog; "Keep editing"
returns to the form with the edit intact; "Discard changes" closes and discards; the explicit
Cancel button is unaffected. `npx tsc --noEmit` and `npx eslint` both clean on the touched files.
