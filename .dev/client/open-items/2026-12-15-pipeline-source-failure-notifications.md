# 2026-12-15, ASK, notify someone when an intake source fails twice in a row

Source: conversation/2026-12-15-0900-client.md, Fabian's point 2
Status: new

"Nobody is told when a source fails. notification_channels is empty, so a failure like this
stays invisible until someone goes looking for a document. ... Two failed runs of the same source
in a row should send us a message." Filing already has a failure record, a badge and a retry;
intake (`pipeline_runs`) has none of it.

Investigated 2026-12-15, not yet built (deferred to a future session by explicit instruction):

- The Hub's existing in-app bell mechanism (`notification_events` + `notify_administrators()`,
  `supabase/schema/0020_system_notifications.sql`) has nothing wired to `pipeline_runs` today.
- book-keeping's own `cli/relay_alerts.py` / `adapters/outbound/slack_alert_relay.py` forwards a
  tenant's own unacknowledged bell pings into W&T's Slack workspace, but only rows whose
  `payload->>'alert_key'` is set -- no existing Hub notification sets that key today, confirmed by
  grep (zero hits), so nothing is Slack-relay-eligible yet regardless of this fix.
- Checked live (read-only, via book-keeping's own sanctioned `bootstrap` read path, no secrets
  exposed): the W&T Slack bot token is connected, but tenant `vanopen` has no
  `alerts.slack_channel_id` configured -- a config step in book-keeping's admin-ui, not code.
- Could not confirm whether `relay-alerts` runs on a recurring cron on the production box (not
  present in this repo's own scheduling machinery per the tenant-scheduling skill) or only
  manually -- needs asking W&T ops, not assuming either way.

Three separate pieces, only the first is a Hub-code change:
1. A trigger on `pipeline_runs` firing once at the 1-to-2-consecutive-failure transition per
   source, writing a `notification_events` row with `alert_key` set (needs a small extension to
   `send_system_ping`/`notify_administrators`, which don't accept that today).
2. book-keeping config: set `alerts.slack_channel_id` for `vanopen` (Fabian/W&T, not this repo).
3. Confirm `relay-alerts` is actually scheduled, not just callable.
