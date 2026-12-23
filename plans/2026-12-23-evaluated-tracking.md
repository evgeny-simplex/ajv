# Evaluated properties and items of branches

## Problem

Properties and items evaluated by a branch of `anyOf`, `oneOf`, `then`, `else` or schema `dependencies` are tracked
in a variable assigned in the branch condition (lib/compile/util.ts:107-115). With Ajv2019 and Ajv2020 this variable
is compiled also for schemas without unevaluated keywords.

- A `TypeError` is thrown by `patternProperties` after such a keyword when validation of the branch that evaluated
  properties fails or the branch is not applied ("Cannot set properties of undefined"), and, in strict code (option
  `code.es5`, standalone code), when all properties were evaluated by a branch ("Cannot create property ... on
  boolean 'true'"). The key is written as `props[key] = true` (lib/vocabularies/applicator/patternProperties.ts:79).
- Properties and items evaluated by a failed branch are accepted by `unevaluatedProperties` and `unevaluatedItems`,
  when validation of the branch fails after they are evaluated. In a merge in a branch condition, the variable of the
  branch is used as the variable of the parent schema (lib/compile/util.ts:108).
- After such a keyword, arrays longer than one item are rejected by `unevaluatedItems` when all items were evaluated
  by a branch, and all items are accepted when no branch that evaluated items is valid. The check is `len > items`,
  with `items` equal to `true` or `undefined` (lib/vocabularies/unevaluated/unevaluatedItems.ts:30, 32). #1909, #2713

## Change

In a branch condition, a variable of the parent schema is assigned. `undefined`, no evaluated properties or items, and
`true`, all of them, are accepted by every reader and writer of the variable, as by `unevaluatedProperties`.

| File | Change |
|---|---|
| lib/compile/util.ts | in a branch condition, the variable of the branch is assigned to a new variable, also before static properties or items are merged into it; a variable is accepted by `evaluatedPropsToName` |
| lib/vocabularies/core/ref.ts | the evaluated properties and items of a called function are merged without the request for a new variable, as they are already read into a new variable |
| lib/vocabularies/applicator/patternProperties.ts | with a variable of an earlier keyword: `props = props \|\| {}` before the loops; a matching key is recorded when `props !== true` |
| lib/vocabularies/unevaluated/unevaluatedItems.ts | with a variable: the number of evaluated items is `items === true ? len : items \|\| 0` |
| spec/issues/evaluated_in_branches.spec.ts | each case with the options `allErrors` and `code.es5`, and as standalone code |

```mermaid
flowchart TD
  branch["branch subschema: variable props1"] --> cond{"branch valid?"}
  cond -- "yes" --> own["parent: var props2 = props1"]
  cond -- "no" --> none["parent: props2 undefined"]
  own --> readers
  none --> readers
  readers["readers and writers of props2"] --> pp["patternProperties: props2 = props2 || {}; key recorded if props2 !== true"]
  readers --> up["unevaluatedProperties: unchanged"]
  readers --> ui["unevaluatedItems: count = items === true ? len : items || 0"]
```
