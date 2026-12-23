# Questions

Principles first. By the answer to Q1, each arm is classed as a test or a structural change; Q2 is about the arms unreachable under Q1; Q3 is independent. Details follow.

```mermaid
flowchart TD
  Q1{"Q1 public inputs"} -->|a| Q2{"Q2 guards unreachable by public inputs"}
  Q1 -->|b| T[every guard is tested]
  Q3{"Q3 published target"}
```

## Principles

### Q1. Which inputs count as public

Under R2, an arm reached by a public input is covered by a test; under R3, an arm reached by none is removed. Breaking changes are excluded by D4.

- a. The entry points with their options, methods and properties (`ajv.scope` among them), the keyword API (`KeywordCxt`, its `CodeGen`, and the `SchemaCxt` fields set by user keywords), and the names imported from `ajv/dist` by ajv-validator packages and fastify (such as `getData`, `reportError`, `_Code`, `and`, `or`). Consequence: 128 arms are covered by tests and 26 are removed by structural changes; other internal functions can be changed freely.
- b. Every export of every module in `dist`. Consequence: the structural changes are replaced by tests of internal helpers, and those tests fail on later refactoring.
- c. Documented API only. Consequence: 22 arms of `CodeGen` and `ValueScope` are counted as unreachable, although `CodeGen` is used by ajv-errors.

Recommendation: a.

### Q2. Guards for states that no public input produces

With Q1 a, the removal of 2 arms needs a decision: `parentSchema?.nullable` in `vocabularies/jtd/error.ts:18, 22`. `KeywordErrorCxt.parentSchema` is optional, because the error context of a false schema lacks a parent; JTD errors are reported only through `KeywordCxt`, where it is set.

- a. S1–S9, whose only public type change is the narrower value type of `_Code.names` in S1; the 2 JTD arms are covered by a direct test of the exported helper with a context lacking `parentSchema`. Consequence: with S9, the message of one misuse changes from "ajv implementation error" to the message of `reset()`; with S6, one repeated strict-mode warning fewer is logged.
- b. `KeywordErrorCxt.parentSchema` becomes required. Consequence: TypeScript code building such a context without it fails to compile; excluded by D4.
- c. Every guard is covered by tests of internal functions. Consequence: internal invariants are fixed by tests.

Recommendation: a.

### Q3. Published TypeScript target

Under R1, the published code is measured. The target is ES2018, as stated for the bundles in docs/guide/environments.md.

- a. ES2018 is kept; 2327 arms are measured.
- b. ES2020; 2119 arms are measured. The 17 alternatives of `?.` and `??` are no longer counted and stay untested. Support of browsers without ES2020 ends; Node.js 18 is unaffected.

Recommendation: a.

## Details

A fix is recommended in this work only when it removes code; other defects are covered by a test of the current behaviour and fixed separately.

### Q4. Error message of a `$data` keyword without `schemaType`

`compile/errors.ts:14`: `schemaType` is always an array, so the message is `"k" keyword must be  ($data)`, and the text `"k" keyword is invalid ($data)` is unreachable.

- a. The condition becomes `schemaType.length`; the message of such keywords becomes `"k" keyword is invalid ($data)`.
- b. The unreachable text is removed; the message is unchanged.

Recommendation: a.

### Q5. Reference to a root through its `addSchema` key

`compile/index.ts:322`: a schema is added with a key that differs from its `$id`, and a `$ref` through a JSON pointer leads to a subschema `{$ref: "<key>"}`. Ajv throws `MissingRefError` at compilation; a `$ref` to the key itself is resolved.

- a. The error is tested.
- b. The root check in `getJsonPointer` is removed. The reference is resolved to the root; all tests pass (run 51388819371); 2 arms fewer are counted.

Recommendation: b.

### Q6. `{$data: ""}`

`""` is the JSON pointer of the root data, and `$data` is defined as a JSON pointer in the docs. In `KeywordCxt`, `{$data: ""}` is read as a literal value, because `""` is falsy; the root data is returned by `getData("")`.

- a. The behaviour is kept; `getData("")` is tested through a keyword.
- b. `{$data: ""}` is read as the root data; the meaning of schemas with it changes.

Recommendation: a.

### Q7. Functions compiled during a failed compilation

Schema `b` holds a `$ref` to `e`, and `e` holds refs to `b` and to a missing schema. During the compilation of `e`, `b` is compiled, and then Ajv throws. `b` remains cached: Ajv throws a `TypeError` when `b` is called, and "ajv internal error" from `standaloneCode` of `b`.

- a. The current behaviour is tested.
- b. On failure, the functions compiled during that compilation are discarded; Ajv then throws the `MissingRefError` of `e` from `getSchema(b)`.

Recommendation: a.

### Q8. Empty evaluated properties set by a user keyword

A user keyword sets `it.props = {}` before `unevaluatedProperties`: Ajv throws a `TypeError` at compilation, although `{}` is a value of the type of `it.props`.

- a. A non-empty map is tested.
- b. An empty map is treated as no evaluated properties in `unevaluatedProperties`; one more arm, with a test.

Recommendation: a.

### Q9. Empty `enum` in draft 2019-09 and 2020-12

`enum: []` is valid by their meta-schemas; draft-06 and draft-07 require one item. Ajv throws "enum must have non-empty array" for every draft; 12 tests of the suite fail.

- a. The error is kept; the suite tests are skipped.
- b. `enum: []` is accepted in 2019-09 and 2020-12; all data is invalid against such a schema.

Recommendation: a.

### Q10. `removeSchema(true)`

Boolean schemas are allowed by the parameter type; Ajv throws "invalid parameter".

- a. The error is kept and tested.
- b. The cached boolean schema is removed.

Recommendation: a.
