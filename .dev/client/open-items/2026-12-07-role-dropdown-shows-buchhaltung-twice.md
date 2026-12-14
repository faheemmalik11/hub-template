# 2026-12-07, ASK, role dropdown shows "Buchhaltung" twice

Fabian, 7 Dec 2026 (see `.dev/client/conversation/2026-12-07-1942-client.md`): while moving
Nicole Kemmerich to the broker role in Team, he flagged that the role dropdown shows
"Buchhaltung" twice, because assistant and bookkeeper carry the same German label. Lea and Robin
are about to use exactly that dropdown. A template defect -- fix on `dev` and merge in, not on
this branch alone.

Source: .dev/client/conversation/2026-12-07-1942-client.md

Investigated 7 Dec 2026: not a code issue. `src/lib/i18n/locales/de.ts`'s `team.role.assistant`
("Assistenz") and `team.role.bookkeeper` ("Buchhaltung") were already distinct, confirmed via
`git log -p --follow` -- each key was introduced once, already with its current value, no prior
collision. The real duplicate was in live production data: `public.roles` had
`assistant.label = "Buchhaltung"`, identical to `bookkeeper.label`, the fallback `useRoleLabel()`
uses when a role has no matching i18n key or (depending on code path) as the dropdown's effective
source. Fixed directly, 7 Dec 2026: `assistant.label` updated to `"Assistenz"`, matching the i18n
value. Confirmed live afterward: `assistant`/`bookkeeper` now have distinct labels.
Not a `dev` code change -- nothing to merge, the template's own i18n was already correct.

Status: done
