# Evaluated properties and items of branches

## Problem

Properties and items evaluated by a branch of `anyOf`, `oneOf`, `then`, `else`, `dependencies`, `dependentSchemas`
or `discriminator` are merged into the parent schema inside the branch condition (lib/compile/util.ts:108, 115,
lib/compile/validate/index.ts:518). With Ajv2019 and Ajv2020 this merge is compiled also for schemas without
unevaluated keywords.

- A `TypeError` is thrown by `patternProperties` after such a keyword when validation of the branch that evaluated
  properties fails or the branch is not applied ("Cannot set properties of undefined"), and, in strict code (option
  `code.es5`, standalone code), when all properties were evaluated by a branch ("Cannot create property ... on
  boolean 'true'"). The key is written as `props[key] = true` (lib/vocabularies/applicator/patternProperties.ts:84).
- Properties and items evaluated by a failed branch are accepted by `unevaluatedProperties` and `unevaluatedItems`,
  when validation of the branch fails after they are evaluated: the variable of the branch is used as the variable of
  the parent schema (lib/compile/util.ts:108).
- After such a keyword, arrays longer than one item are rejected by `unevaluatedItems` when all items were evaluated
  by a branch, and all items are accepted when no branch that evaluated items is valid. The check is `len > items`,
  with `items` equal to `true` or `undefined` (lib/vocabularies/unevaluated/unevaluatedItems.ts:25, 30, 32). #1909,
  #2713
- In array items, properties and items evaluated for an earlier item are accepted for a later item to which the
  branch is not applied or for which it fails. The variable of the merge is declared inside the branch condition
  (lib/compile/util.ts:115), or is the variable of the branch, and a `var` keeps its value between loop iterations.

## Change

Before the code of its branches, each such keyword declares the variables of the evaluated properties and items of
the parent schema with `undefined`, unless they are a variable already or `true`. The first merge in a branch
condition assigns its result to the variable, and later merges extend it. Where no branch is valid or applied, the
variable is `undefined`, as at the top level of a validation function before the change. `undefined`, no evaluated
properties or items, and `true`, all of them, are accepted by every reader and writer of the variable, as by
`unevaluatedProperties`.

| File | Change |
|---|---|
| lib/compile/validate/index.ts | `KeywordCxt.declareEvaluated()`: the declaration; `mergeEvaluated(schCxt, Name)` assigns the result to the declared variable, or, without a declaration, declares a variable in the condition, as before |
| lib/compile/util.ts | `assignResult` of `makeMergeEvaluated`: the result assigned to the declared variable; after a `SharedPropsName` result the variable is a `SharedPropsName` |
| lib/vocabularies/code.ts (`anyOf`), lib/vocabularies/applicator/oneOf.ts, if.ts, dependencies.ts (`dependencies`, `dependentSchemas`), lib/vocabularies/discriminator/index.ts | `cxt.declareEvaluated()` before the branches; in if.ts after the merge of the `if` subschema |
| lib/vocabularies/core/ref.ts | the evaluated properties and items of a called function merged without the request for a variable |
| lib/vocabularies/applicator/patternProperties.ts | with a variable of an earlier keyword: `props = writableProps(props)` before the loops and a matching key recorded, both when `props !== true` |
| lib/vocabularies/unevaluated/unevaluatedItems.ts | with a variable: the number of evaluated items is `items === true ? len : items \|\| 0` |
| spec/issues/1909_evaluated_in_branches.spec.ts | each case with the options `allErrors`, `inlineRefs: false` and `code.es5`, and as standalone code; array items with a branch that fails or is not applied to a later item, for each keyword |
| spec/issues/referenced_evaluated_properties.spec.ts | `patternProperties` after `anyOf` with `$ref` to the schema being compiled |

```mermaid
flowchart TD
  declare["before the branches: var props0 = undefined"] --> branch["branch: subschema with a variable props1 or a static set"]
  branch --> cond{"branch valid and applied?"}
  cond -- "yes, first merge" --> assign["props0 = props1, or the static set with earlier properties"]
  cond -- "yes, later merge" --> extend["props0 extended"]
  cond -- "no" --> keep["props0 unchanged"]
  assign --> readers
  extend --> readers
  keep --> readers
  readers["unevaluatedProperties, unevaluatedItems, patternProperties: undefined and true handled"]
```

```mermaid
sequenceDiagram
  participant L as items loop
  participant K as anyOf, oneOf, if, dependencies, discriminator
  participant U as unevaluatedProperties
  L->>K: item i
  K->>K: props0 = undefined
  K->>K: props0 assigned by a valid, applied branch
  K->>U: props0 of item i only
```

## Related

- Properties evaluated before such a keyword are kept only when a branch is valid and applied (#2559, #2675), and
  properties of a failed `if` are counted (#2721): unchanged.
