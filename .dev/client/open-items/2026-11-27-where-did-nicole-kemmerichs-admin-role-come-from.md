# 2026-11-27, QUESTION, where did Nicole Kemmerich's admin role come from

Her app_users row was created 2026-10-06 with role admin directly, no later role_changed entry.
No `user_created` audit row exists for her despite that logging existing in the codebase since
18 Sep 2026, and no matching entry in `auth.audit_log_entries` either, so her account was not
created through the Team screen's normal (audited) flow -- it was inserted directly into the
database. Points to initial Hub setup/onboarding, not a live grant made later through the app.
No code gap found: employees created through the Team screen today are logged correctly.
Source: .dev/client/history/sessions/2026-11/2026-11-27-fabian-26nov-reply-and-reporting-leak.md
Status: answered
