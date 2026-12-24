# Features, switches and flags: the one place

Everything that says what this Hub can do, and what a client can turn off, is found from here.

| What                                                              | Where                                                                                                                                                                                                 |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every key, its default, its parent, its screens and what it needs | `FEATURES.md` here. Generated, never edited by hand                                                                                                                                                   |
| The key names the code uses                                       | `../permissions.ts`                                                                                                                                                                                   |
| Which screen belongs to which key                                 | `../routes.ts`                                                                                                                                                                                        |
| What a new client gets, in the database                           | `../../../supabase/catalogue.sql`                                                                                                                                                                     |
| Which rights each practice exercise needs                         | the table below                                                                                                                                                                                       |
| A client's real switch state                                      | their own database, never in shared files. Read it with `node scripts/codebase/feature-state.mjs <database-url>`, which only reads and lists what differs from the default (`--all` for every switch) |

Rebuild the reference after changing the catalogue, the keys or the routes:

```sh
node scripts/codebase/feature-reference.mjs
```

`npm run test` fails when `FEATURES.md` is out of date.

## Practice exercises and what they need

A practice is hidden for a learner when its keys are off. Defined in
`src/features/onboarding-practice/practice-tasks.ts` and `src/components/layout/app-shell.tsx`.

| Practice                         | Shown when                                                                             |
| -------------------------------- | -------------------------------------------------------------------------------------- |
| Process an invoice               | always                                                                                 |
| When does the system stop?       | always                                                                                 |
| Payment file                     | `page.payment_file` and `payments.write`                                               |
| Record a sale and its commission | `page.commission_deals` and `deals.submit`, and the payment-file practice is not shown |

A role that lacks `invoices.approve`, `invoices.approve_final` or `payments.write` gets a stand-in
for that step. The stand-in table is `src/features/onboarding-practice/practice-stand-in-steps.ts`.

## Before a hub keeps a merge from `dev`

```sh
scripts/client/check-hub.sh <hub-worktree-path> [database-url]
```

It runs typecheck, lint and the tests in that hub, and with a database URL also prints the hub's
switch state and which practices it can offer. Merge one hub at a time, and keep the merge only
when it passes.

## Do the practices still start on this hub?

```sh
E2E_BASE_URL=http://127.0.0.1:<dev-port> npm run e2e
```

Needs the hub's dev server running and a local test user (`E2E_USER_EMAIL`, default
`test.admin@example.test`). It also runs the invoice practice from upload to paid and checks the invoice ends reconciled. It starts each practice the hub offers, checks that the first step
shows, and checks that a practice the hub does not offer cannot be reached. It refuses to run
against a database that is not local.

## Rules for this folder

- New behaviour ships off by default, with a catalogue row, so a client's Hub cannot change under them.
- A bug fix gets no new switch.
- No client name and no client's real switch state is written here.
