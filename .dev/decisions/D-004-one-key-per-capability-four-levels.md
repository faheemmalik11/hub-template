# D-004, 2026-09-17, one key per capability, four levels

Decision: a button that performs an action asks the action key it already has, never a second
key. Only a part with no action behind it gets its own section key. The tree has exactly four
levels: module, page, section, action.
Why: without this rule a capability's enforcement key and its "show this button" key drift apart,
which is the exact failure the single resolver exists to prevent.
Source: .dev/history/feature-catalogue/decisions.md
