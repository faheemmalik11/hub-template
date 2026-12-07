# 2026-12-07, ASK, PropStack commission fields not visible on the property form

Source: this session's own check of K.2 (referral-date field), following up on Fabian's
2026-12-03 message confirming he can see it synced into the database.
Status: done

Checked K.2 properly rather than trusting the sync alone: confirmed directly in PropStack
(Verwaltung > Custom Felder > Objekte) that "Tippgeberbonus-Erstkontakt"
(`tippgeberbonus_erstkontakt`) genuinely exists, matching `supabase/functions/_shared/propstack.ts`'s
`PROPSTACK_REFERRAL_FIRST_CONTACT_FIELD`. Every field in the "Provisionsbeteiligung" custom-field
group showed a warning icon there. PropStack's own tooltip, read directly: "Dieses Feld ist aktuell
nicht in der Maske sichtbar. Wenn das nicht gewollt ist, muss es noch über die Verwaltung
eingefügt werden." -- defining a custom field and placing it on the property's own edit form
(the "Objektmaske") are two separate steps in PropStack; only the first had been done, for this
field and four others in the same group:

- Tippgeberbonus-Stufe (`tippgeberbonus_stufe`) -- referrer_tier
- Interne Provisionsbeteiligung – Mitarbeiter (`interne_provisionsbeteiligung_mitarbeiter`) -- commission_share_user
- Interne Provisionsbeteiligung – Modell (`interne_provisionsbeteiligung_modell`) -- commission_share_model
- Übergabebonus-Empfänger (`ubergabebonus_empfanger`) -- handover_bonus_user
- Tippgeberbonus-Erstkontakt (`tippgeberbonus_erstkontakt`) -- referral_first_contact_on

None of these five were visible to a human editing a property, only reachable via the API (which
is how the sync and the earlier D-009 test values were written). Fixed live in PropStack: added all
five to the existing "Provision" group on the property edit form
(Verwaltung > Custom Felder > Objekte > Zur Objektmaske ->
`https://crm.propstack.de/app/admin/settings/property_view`), via that group's own
"Feld hinzufügen" picker, no new group created. Verified two ways after saving: the warning icons
are gone on the Custom Felder admin page, and all five fields now actually render under "Provision"
on a real property's Details tab (checked on Richard-Wagner-Straße 4 / CRM-5609605,
`https://crm.propstack.de/app/portfolio/properties/5609605`). The sync/read side was already
correct and untouched; this only fixed the human data-entry path.
