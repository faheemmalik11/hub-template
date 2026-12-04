# 2026-11-27, QUESTION, should bonuses.suggest_referrer be switched off

Answered, 30 Nov 2026: not deliberate. Checked `feature_settings`' own audit columns directly --
`bonuses.suggest_referrer` was switched on 20 Nov 2026 10:34:27 UTC by this session's own account,
for that day's live bonus test; `bonuses.suggest` was switched back off the same day at 14:57:38
as that test's cleanup, but `bonuses.suggest_referrer` was never reverted alongside it. Switched
off now, confirmed live. Its own catalogue description already says "switch on only once the
client has confirmed the values," which still has not happened -- Lea's six decisions remain
open.
Source: .dev/client/history/sessions/2026-11/2026-11-27-fabian-26nov-reply-and-reporting-leak.md
Status: done
