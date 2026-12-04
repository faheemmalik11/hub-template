# 2026-11-27, QUESTION, is referrer_contact just a relabelled partner relationship

Confirmed live, 30 Nov 2026: yes. It is a `partner`-type relationship ("Verknüpfte Kontakte") whose
free-text `name` is "Tippgeber", same convention "Käufer" already uses for buyer relationships.
Confirmed the UI is not single-slot either (clicked "+" live, a second row appeared) -- two
referrers (Memelstraße 19's real case) already works without any PropStack-side change. Built and
deployed: `properties.referrer_contact_external_id`, synced via the existing `propstack-sync`
pipeline, read from `unit.relationships` not a custom field. Verified against all 849 live
properties, zero errors, correctly `null` everywhere (nobody has entered one yet). Resolving the
external id into a Hub `customers` row, and wiring it into actual bonus payout, is intentionally
not built yet -- see `.dev/client/plans/features/propstack-seven-fields.md`, which recommends that as a
later, separate slice.
Source: .dev/client/history/sessions/2026-11/2026-11-27-fabian-26nov-reply-and-reporting-leak.md,
.dev/client/plans/features/propstack-seven-fields.md
Status: done
