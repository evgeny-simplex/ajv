# Branch coverage to 100%

## Problem

2181 of the 2327 branch arms of the published code are run by the tests, and 13 more arms are excluded from the count by `istanbul ignore` comments. CI accepts any change of the other 146 arms.

The JSON-Schema-Test-Suite is pinned at a commit of 2021-11-04; suite tests added since then are not run.

## User stories

- U1. The maintainer, before a release, knows that every branch arm of the published code runs in a test.
- U2. A contributor sees CI fail when a change leaves a branch arm without a test.
- U3. A reviewer reads coverage on the lines of `lib/*.ts`, the lines of the diff.
- U4. The maintainer sees which cases of the current JSON-Schema-Test-Suite Ajv fails, and why.

## Product surface

| Where | Change |
|---|---|
| CI job `build` | fails below 100% branch coverage |
| coverage report and Coveralls | lines of `lib/*.ts` instead of `dist/*.js` |
| `spec/` | tests for the arms reached by public inputs |
| `lib/` | structural changes for the arms reached by no public input |
| `spec/JSON-Schema-Test-Suite` | pinned at a newer commit, in two steps |

## Flows

```mermaid
flowchart LR
  push[push or pull request] --> build["build: Node.js 18, 20, 22, 24<br>npm run test-ci"]
  build --> nyc["nyc: branches of dist/*.js"]
  nyc --> check{"100% branches?"}
  check -->|yes| pass[CI passes]
  check -->|no| fail["CI fails; report on lib/*.ts lines"]
```

## Principles and rules

- R1 (U1) Coverage is measured on `dist/*.js` as built for npm, with the published TypeScript target.
- R2 (U1) An arm reached by a public input is covered by a test, with the input in the test title.
- R3 (U1) An arm reached by no public input is removed by a structural change, such as a precise type or one code path instead of two; the result of every public input stays the same.
- R4 (U1) No arm is excluded by an `istanbul ignore` comment; the 13 existing comments are removed under R2 or R3.
- R5 (U1, U4) A change of public behaviour or API is made only after the maintainer's decision.
- R6 (U3) Arms are mapped to `lib/*.ts` through the source maps that `tsc` writes.
- R7 (U2) CI fails below 100% branch coverage.
- R8 (U4) The suite is upgraded in two steps: to the last commit with the old layout, then to the current layout.

## System design

Today ts-node (option `allowJs`) compiles `dist/*.js` again before it is loaded by the tests, and the report is mapped back to `dist` through its source map. Without `allowJs` in the tests, nyc instruments `dist/*.js` as built and reports through the `tsc` source maps on `lib/*.ts`.

```mermaid
flowchart LR
  lib[lib/*.ts] -->|"tsc ES2018 + maps"| dist[dist/*.js]
  dist -->|"today: ts-node allowJs"| copy[recompiled copy] --> nyc1["nyc report: dist/*.js"]
  dist -->|"proposed: as built"| nyc2["nyc report: lib/*.ts"]
```

Arms measured on master, Node.js 22:

| Variant | Arms | Not run | Report |
|---|---|---|---|
| today | 2327 | 146 | dist |
| without `allowJs` | 2327 | 146 | lib |
| target ES2020, without `allowJs` | 2119 | 129 | lib |

On Node.js 18 the counts are the same. With the ES2020 target, 17 arms fewer are counted, all alternatives of `?.` and `??` that are not run (Q3).

```mermaid
pie showData
  title 146 arms not run + 13 ignored
  "test (R2)" : 128
  "structural (R3)" : 26
  "maintainer decision (R5)" : 3
  "decided with the maintainer" : 2
```

The test-suite upgrade:

```mermaid
flowchart LR
  a["e82bfdfa<br>2021-11-04<br>pinned today"] -->|"step 1"| b["5441877<br>2026-06-14<br>last tests/draft*"] -->|"step 2"| c["main<br>validation/tests<br>compatibility, tags, externalSchemas"]
```

At 5441877 Ajv fails 332 of 7944 tests; 217 of them are format checks of ajv-formats.
