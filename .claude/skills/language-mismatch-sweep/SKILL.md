---
name: language-mismatch-sweep
description: Find and fix text shown in the wrong language on a bilingual (or client-language) product — English leaking into a German-facing screen, or the reverse. Use when a client reports "this is still in English", before a translation sign-off or client demo, after porting a feature or document type from another client's config, or when a screen's labels were just confirmed correct but its warnings/errors/instructions next to them are not.
---

# Wrong language is a different bug than wrong words

A sibling skill, `hub-plain-language`, fixes text that's in the right language but reads like an
engine wrote it. This skill is for the bug one step earlier: text that's in the *wrong* language
entirely. Don't conflate them — a label that says "zu_pruefen" in German is a plain-language bug;
a label that says "pending review" on a German screen is a language-mismatch bug. They need
different fixes and often different code paths.

The trap: once a screen's main labels are confirmed correct, everyone assumes the screen is done.
It rarely is — the warnings, the instructions, the error text, and anything built from a second
repo keep leaking the wrong language long after the obvious labels are fixed, because they're
built by different code than the labels were.

## The five places this bug actually lives

### 1. A literal string with no translation wrapper

The most common shape: every other string on a screen goes through the translation function,
and one doesn't.

```ts
// everything else on this screen: t("review.markReviewed")
// this one field: printed as-is, straight from the data layer
<p>{finding.headline}</p>
```

Grep the component for the render calls that are NOT wrapped in the project's translation call
(`t(...)`, `useTranslations`, whatever this project uses) and check each one by hand — a string
assembled with `+` or an f-string/template literal right before display is the usual tell, since
it looks like "dynamic content" rather than "a label someone forgot," so reviewers skip it.

### 2. A separate service writes the final sentence, not a key

If the string comes from a database column, trace *who writes that column*, not just who reads
it. If the writer is a different repository/service, ask directly: does that service have any
concept of language at all, or does it just build one hardcoded sentence and hand it over? If the
answer is "it just builds a sentence," the fix cannot be a find-and-replace on the string — you'd
be hardcoding the client's language into a system that may serve other clients in other languages.
Change the writer to emit a stable code + parameters instead of prose, and translate at the
display layer, the same shape every other label on the screen already uses.

### 3. A lookup/fallback dictionary built for a different key set

A `humanize()`/`prettify()`/`titleCase()` fallback function is a loud signal: it exists because
*something* wasn't in the dictionary. Before writing a new dictionary entry, check whether the
dictionary was actually built for *this* field's source at all, or for an older, different one
that happened to share a similar shape. Count how many of the current real keys actually hit the
dictionary versus fall through to the humanizer — a low hit rate means the dictionary is stale,
not that a few entries are missing.

### 4. Dates, numbers and enums formatted with no locale, or the wrong one

`date.toLocaleDateString()` with no locale argument renders in whatever the server/browser
defaults to, not the client's language. Same for a bare `new Intl.NumberFormat()`. Grep every
date/number formatting call on a page you're sweeping and confirm it takes an explicit locale
argument tied to the active language, not the environment's default. An enum value stored
lowercase in the database (`verbrauch`, `bedarf`) printed verbatim is a related case — it's the
right language but the wrong register, which still reads as a mistake to a reader expecting
proper capitalisation.

### 5. Literals that live outside the normal translation tooling

Server-side email templates, edge/serverless functions, CLI scripts, seed/migration data, PDF
generators — anything that builds a final string outside the component tree. A project's
translation-coverage check (a missing-key linter, a message-file diff) only ever looks at the
message files; it has no way to catch a hardcoded sentence sitting in a Postgres migration or a
mail-sending function. These have to be swept by hand, by grepping for the client-visible phrases
directly across the whole repo (and any sibling repo that writes into the same database), not by
trusting the translation tooling's "all green."

## Method

1. Get the exact reported string(s) and the exact screen/state they appeared on. Don't trust a
   paraphrase — the reporter's exact words usually leak which of the five patterns above it is.
2. Find the render site, confirm it's really unwrapped (pattern 1) before assuming anything more
   exotic.
3. If the value comes from the database, find the write site. If the write site is a different
   repo or service, stop and check whether that service is shared by more than one client/tenant
   before touching it — see this project's own cross-repo skills for what "never edit it from
   here" looks like when that's true. A quick hardcode there can silently change behaviour for
   someone else entirely.
4. If the value comes from a lookup function, check the function's actual hit rate against the
   current real data before extending it — don't add one entry and call it fixed if the whole
   dictionary is scoped to the wrong source.
5. Re-sweep the *whole* screen, not just the reported string. The five patterns rarely travel
   alone — a screen with one unwrapped literal usually has several, just not all reported yet.
6. Fix at the layer that already works for the rest of the screen (the existing translation call,
   the existing message-key convention), not a one-off local patch, so the next person extending
   this screen follows the pattern instead of rediscovering it.

## Checklist

- [ ] Reproduced the exact reported string, on the exact screen/state, not a paraphrase
- [ ] Found the real render site and confirmed whether it's wrapped in this project's translation
  call
- [ ] If database-sourced: found the write site, and whether it's in a different, possibly shared
  repo
- [ ] If dictionary-sourced: checked the dictionary's hit rate against current real keys, not just
  added one entry
- [ ] Every date/number formatter on the swept screen has an explicit, correct locale
- [ ] Swept for the same bug in server-side code (emails, edge functions, seed data) that no
  translation-coverage tool would catch
- [ ] Re-swept the whole screen once the reported string was fixed, not just that one string
- [ ] The fix goes through the same mechanism the rest of the screen already uses
