# Branch coverage: specification

Lines are lines of `lib/` at e504feba. Inputs were checked in fork CI by `spec/coverage-probe.spec.ts` on the branch `ep/coverage-probe-ci` (runs 51386835365 to 51392896300): with the probes, 23 arms stay uncovered, the 18 structural, 3 decision and 2 held arms below.

## Measurement

In `spec/tsconfig.json`, `compilerOptions.allowJs` is set to `false`. ts-node then leaves `dist/*.js` as built, nyc instruments it and maps it to `lib/*.ts` through the `dist/*.js.map` files that `tsc` writes and npm publishes.

Run 51382947041, Node.js 22 unless stated, `AJV_FULL_TEST=true`:

| Variant | Arms | Not run | Report | nyc test-spec, s (2 samples) |
|---|---|---|---|---|
| today | 2327 | 146 | dist | 75, 87 |
| today, Node.js 18 | 2327 | 146 | dist | 110, 63 |
| `allowJs: false` | 2327 | 146 | lib | 76, 73 |
| `allowJs: false`, `--source-map=false` | 2327 | 146 | dist | 52, 69 |
| ES2020, `allowJs: false` | 2119 | 129 | lib | 49, 62 |
| ES2020, `allowJs: false`, `--source-map=false` | 2119 | 129 | dist | 50, 42 |

The 17 arms not counted with ES2020: `compile/codegen/scope.ts:205`, `compile/index.ts:98, 217, 272`, `core.ts:249, 250, 258, 260`, `standalone/index.ts:31, 53, 69, 79`, `vocabularies/discriminator/index.ts:69, 75` (2), `vocabularies/jtd/error.ts:18, 22`.

In the last pull request, `"check-coverage": true` and `"branches": 100` are added to the `nyc` section of `package.json`, with a CI check that fails on an `istanbul ignore` comment in `lib/`.

## Inventory

| Resolution | Not run (146) | Ignored (13) | Total |
|---|---|---|---|
| test | 123 | 5 | 128 |
| structural | 18 | 8 | 26 |
| decision | 3 | 0 | 3 |
| held | 2 | 0 | 2 |

```mermaid
pie showData
  title 159 arms
  "test" : 128
  "structural" : 26
  "decision (Q2, Q4)" : 3
  "held" : 2
```

### Arms not run

| Arm | Arms | Case | Resolution | Input or change |
|---|---|---|---|---|
| 2019.ts:35, 42 | 2 | `meta: false`; meta-schema absent | test | `new Ajv2019({meta: false})`, then `validateSchema` |
| 2020.ts:23 | 1 | `discriminator: true` | test | Ajv2020 added to the instances of spec/discriminator.spec.ts |
| 2020.ts:29, 36 | 2 | `meta: false`; meta-schema absent | test | `new Ajv2020({meta: false})`, then `validateSchema` |
| compile/codegen/code.ts:130 | 1 | number before a string literal in `str` | test | `str` template with the number 1 followed by text |
| compile/codegen/code.ts:135 | 1 | empty first code in `strConcat` | test | `strConcat(nil, code)` |
| compile/codegen/index.ts:156 | 1 | code that renders empty | test | empty code passed to `gen.code`, then `optimize()` |
| compile/codegen/index.ts:247 | 1 | `else if (true)` optimized | test | `gen.if(a).elseIf(true).code(b).endIf()`, then `optimize()` |
| compile/codegen/index.ts:291 | 1 | `for` body removed by optimization | test | `gen.for` with a body that declares an unused constant, then `optimize()` |
| compile/codegen/index.ts:670 | 1 | `return` with no node | test | `gen.return(() => undefined)` throws |
| compile/codegen/index.ts:676 | 1 | `try` with no catch and finally | test | `gen.try(body)` throws |
| compile/codegen/index.ts:707 | 1 | `endBlock` outside a block | test | `gen.endBlock()` throws |
| compile/codegen/index.ts:709 | 2 | wrong node count; `nodeCount` passed | test | `gen.block(body, 1)` with a body that adds no node throws |
| compile/codegen/index.ts:751 | 1 | error without a second block kind | test | `gen.endFunc()` outside a function throws |
| compile/codegen/index.ts:783 | 1 | count of `from` absent | structural | S1 |
| compile/codegen/index.ts:822 | 2 | count of `names` absent; count of `from` absent | structural | S1 |
| compile/codegen/scope.ts:65 | 1 | `new Scope()` without options | test | `new Scope().name("x")` |
| compile/codegen/scope.ts:84 | 1 | prefix reserved by the parent scope | test | `gen.name(p)` where `p` is a prefix of the external scope throws |
| compile/codegen/scope.ts:138 | 1 | value without `ref` | test | `gen.scopeValue("p", {ref: undefined})` throws |
| compile/codegen/scope.ts:160 | 1 | unknown prefix | test | `gen.getScopeValue("p", 1)` returns undefined |
| compile/codegen/scope.ts:164 | 1 | `scopeRefs` default values | test | `ajv.scope.scopeRefs(name)` |
| compile/codegen/scope.ts:166 | 1 | name without value in `scopeRefs` | test | `scopeRefs(name, {p: new Set([scope.name("p")])})` throws |
| compile/codegen/scope.ts:172 | 1 | `scopeCode` default values | test | `ajv.scope.scopeCode()` |
| compile/codegen/scope.ts:179 | 1 | name without value in `scopeCode` | test | `scopeCode({p: new Set([scope.name("p")])})` throws |
| compile/codegen/scope.ts:196 | 1 | prefix without names | test | `scopeCode({p: undefined})` |
| compile/codegen/scope.ts:205 | 2 | `getCode` absent; value without code | test | `scopeCode()` for a value without `code` throws `ValueError` |
| compile/errors.ts:14 | 1 | `$data` message without schema type | decision | Q4 |
| compile/errors.ts:173 | 1 | `messages: false` | test | `new Ajv({messages: false})`, then an invalid value |
| compile/index.ts:98 | 1 | boolean schema without `baseId` | test | `new AjvJTD({validateSchema: false, inlineRefs: false})`, `{definitions: {a: true}, ref: "a"}` |
| compile/index.ts:186 | 1 | top-level evaluated items computed at run time | test | Ajv2019 `{anyOf: [{items: [true]}, {items: [true, true]}]}` |
| compile/index.ts:217 | 1 | root without `localRefs` | structural | S2 |
| compile/index.ts:272 | 2 | alias to a schema that is not added; its optional chaining | test | `addUsedSchema: false`, an inner `$id`, then `getSchema("<inner id>#/type")` |
| compile/index.ts:303 | 1 | JSON pointer into a boolean schema | test | `{definitions: {a: true}, $ref: "#/definitions/a/b"}` throws `MissingRefError` |
| compile/index.ts:322 | 1 | pointer target that refers to its root | test | `addSchema({$id: "a", definitions: {x: {$ref: "b"}}}, "b")`, then `{$ref: "a#/definitions/x"}` (Q5) |
| compile/jtd/parse.ts:74 | 1 | parser code logged on error | structural | S3 |
| compile/jtd/parse.ts:74, 345 | 2 | parser error before the code exists; missing definition | test | `compileParser({ref: "missing"})` throws |
| compile/jtd/serialize.ts:70 | 1 | serializer code logged on error | structural | S3 |
| compile/jtd/serialize.ts:70, 250 | 2 | serializer error before the code exists; missing definition | test | `compileSerializer({ref: "missing"})` throws |
| compile/jtd/serialize.ts:186 | 1 | properties overlap | test | `compileSerializer` with `a` in `properties` and `optionalProperties` throws |
| compile/jtd/serialize.ts:202 | 1 | additional properties with no declared ones | test | `compileSerializer({properties: {}, additionalProperties: true})({a: 1})` |
| compile/resolve.ts:31, 70 | 2 | default `limit`; default `id` | structural | S4 |
| compile/resolve.ts:121 | 1 | `$id` equal to its own JSON pointer | test | `{$id: "u", definitions: {x: {$id: "u#/definitions/x"}}, $ref: "#/definitions/x"}` |
| compile/resolve.ts:134 | 1 | invalid anchor | test | `{definitions: {a: {$anchor: "-a"}}}` throws |
| compile/util.ts:24, 35, 41 | 3 | boolean schema in `checkUnknownRules`, `schemaHasRules`, `schemaHasRulesButRef` | structural | S5 |
| compile/validate/boolSchema.ts:15 | 1 | `$async` schema without rules | test | `compile({$async: true})` resolves to the data |
| compile/validate/dataType.ts:77 | 1 | type that is not coercible | structural | S6 |
| compile/validate/index.ts:132 | 1 | boolean schema in `schemaCxtHasRules` | structural | S5 |
| compile/validate/index.ts:191 | 1 | `$comment` neither `true` nor a function | test | `new Ajv({$comment: "x"})` ignores comments |
| compile/validate/index.ts:216 | 1 | top-level evaluated items computed at run time | test | as compile/index.ts:186 |
| compile/validate/index.ts:439 | 1 | `reset` without `trackErrors` | test | code keyword calling `cxt.reset()` throws |
| compile/validate/index.ts:459 | 2 | default `valid`; default `$dataValid` | test | code keyword calling `cxt.check$data()` |
| compile/validate/index.ts:480 | 1 | schema type that is not an array | structural | S6 |
| compile/validate/index.ts:517 | 1 | evaluated items checked after all properties | test | Ajv2019 `{$ref: "#/$defs/a", anyOf: [{}], $defs: {a: {additionalProperties: true}}}` |
| compile/validate/index.ts:550 | 1 | empty JSON pointer | test | code keyword that calls `getData("", cxt.it)` (Q6) |
| compile/validate/index.ts:552 | 1 | invalid JSON pointer | test | `{const: {$data: "/a~2"}}`, `validateSchema: false`, throws |
| compile/validate/index.ts:557 | 1 | invalid relative JSON pointer | test | `{const: {$data: "x"}}`, `validateSchema: false`, throws |
| compile/validate/index.ts:561 | 1 | index above the root | test | `{const: {$data: "1#"}}` throws |
| compile/validate/index.ts:564 | 1 | data above the root | test | `{properties: {b: {const: {$data: "2/a"}}}}` throws |
| compile/validate/keyword.ts:23 | 1 | macro with `validateSchema: false` | test | macro keyword, `validateSchema: false` |
| compile/validate/keyword.ts:52, 82 | 2 | modifying keyword with `errors: false`; synchronous keyword with `errors: false` | test | `{modifying: true, errors: false, validate}` |
| compile/validate/keyword.ts:121 | 1 | `compile` returns undefined | test | keyword `compile: () => undefined` throws |
| compile/validate/keyword.ts:167 | 1 | invalid keyword value with `validateSchema: "log"` | test | keyword `metaSchema: {type: "string"}`, value 1 |
| compile/validate/subschema.ts:53 | 1 | `keyword` and `schema` together | test | `cxt.subschema({keyword, schema})` throws |
| compile/validate/subschema.ts:72 | 1 | neither `keyword` nor `schema` | test | `cxt.subschema({})` throws |
| compile/validate/subschema.ts:73 | 1 | `schema` without paths | test | `cxt.subschema({schema: {}})` throws |
| compile/validate/subschema.ts:92 | 1 | `data` and `dataProp` together | test | `cxt.subschema({keyword, data, dataProp})` throws |
| compile/validate/subschema.ts:108, 110 | 2 | `data` that is not a name; `data` without `propertyName` | test | `cxt.subschema({keyword, data})` with `data` set to an expression |
| core.ts:249 | 1 | `strictSchema` passed | test | `new Ajv({strictSchema: false})` accepts an unknown keyword |
| core.ts:250 | 1 | `strictNumbers` passed | test | `new Ajv({strictNumbers: false})` accepts NaN |
| core.ts:258 | 1 | `messages` passed | test | as compile/errors.ts:173 |
| core.ts:260 | 1 | `schemaId` passed | test | `new Ajv({schemaId: "$id"})` |
| core.ts:324 | 1 | `schemaId: "id"` | test | `new Ajv({schemaId: "id", $data: true})` |
| core.ts:455 | 1 | schema added while it loads | test | `loadSchema` that calls `ajv.addSchema` before it resolves |
| core.ts:554 | 1 | `removeSchema` with another type | test | `removeSchema(true)` throws (Q10) |
| core.ts:600 | 1 | `addKeyword(definition, definition)` | test | throws "invalid addKeywords parameters" |
| core.ts:603 | 1 | empty keyword array | test | `addKeyword({keyword: []})` throws |
| core.ts:659 | 1 | no errors | test | `errorsText(null)` returns "No errors" |
| core.ts:675 | 1 | rule `true` in `RULES.all` | test | `RULES.all.x = true`, then `$dataMetaSchema` |
| core.ts:789 | 1 | format option with undefined value | test | `new Ajv({formats: {f: undefined}})` |
| core.ts:804 | 1 | map entry that names its keyword | test | `new Ajv({keywords: {k: {keyword: "k"}}})` |
| core.ts:845 | 1 | `post` with `type` | test | `addKeyword({type: "object", post: true})` throws |
| core.ts:847 | 1 | `post` keyword | test | `addKeyword({post: true})` |
| core.ts:871 | 1 | `before` an unknown keyword | test | `addKeyword({before: "none"})` logs a warning |
| jtd.ts:53, 59 | 2 | `meta: false`; meta-schema absent | test | `new AjvJTD({meta: false})`, then `validateSchema` |
| refs/json-schema-2020-12/index.ts:28 | 1 | Ajv2020 with `$data` | test | `new Ajv2020({$data: true})` |
| runtime/parseJson.ts:90 | 1 | number at the end of input | test | JTD parser of float64, input `-` |
| runtime/parseJson.ts:133 | 1 | `\u` escape at the end of input | test | JTD parser of string, input `"\u12` |
| runtime/quote.ts:19, 22 | 3 | string with escaped characters; escape from the table; `\u` escape | test | JTD serializer of string, value `a"\u0001` |
| runtime/timestamp.ts:22, 27 | 5 | day beyond the month: `m === 2`; `d === 29`; leap year; year divisible by 100; other year | test | JTD timestamps 2020-02-29, 2019-02-29, 1900-02-29, 2000-02-29, 2021-04-31 |
| runtime/timestamp.ts:33 | 1 | time that does not match | test | JTD timestamp 2021-01-01T1:00:00Z |
| runtime/ucs2length.ts:14 | 1 | high surrogate without a low one | test | `{maxLength: 1}`, value `"\uD800a"` |
| standalone/index.ts:11 | 1 | instance without `code.source` | test | `standaloneCode(new Ajv())` throws |
| standalone/index.ts:25 | 1 | unknown id | test | `standaloneCode(ajv, {x: "missing"})` throws |
| standalone/index.ts:31, 60 | 2 | function without `source` | test | function compiled before `code.source` is set |
| standalone/index.ts:53, 69 | 2 | `source` absent after its check; value absent after its check | structural | S7 |
| standalone/index.ts:73 | 1 | value that is neither validate nor root | test | keyword `validate` function without code throws `ValueError` |
| standalone/index.ts:75 | 1 | wrapper without `validateName` | test | `b` refers to `e`, `e` refers to `b` and to a missing schema; `getSchema(e)` throws, then `standaloneCode(ajv, getSchema(b))` (Q7) |
| standalone/index.ts:79 | 1 | wrapper without `validate` | test | the same two schemas; a keyword `compile` in `e` calls `standaloneCode(ajv, getSchema(b))` |
| standalone/instance.ts:19 | 1 | `AjvPack.getSchema` of an unknown id | test | returns undefined |
| vocabularies/applicator/additionalProperties.ts:85 | 1 | always-valid schema | structural | S6 |
| vocabularies/applicator/contains.ts:57 | 1 | always-valid schema with `maxContains` | test | Ajv2019 `{contains: true, maxContains: 1}` |
| vocabularies/applicator/contains.ts:68 | 1 | `minContains: 0` without `maxContains` | structural | S6 |
| vocabularies/applicator/dependencies.ts:58 | 1 | key `__proto__` | test | `JSON.parse('{"dependencies": {"__proto__": ["a"]}}')` |
| vocabularies/core/ref.ts:106, 116 | 2 | all properties, all items evaluated before `$ref` | test | code keyword with `before: "$ref"` that sets `it.props = true` and `it.items = true` |
| vocabularies/discriminator/index.ts:28 | 1 | keyword without the option | test | `ajv.addKeyword(discriminator)` without `discriminator: true` throws |
| vocabularies/discriminator/index.ts:32 | 1 | `propertyName` not a string | test | `discriminator: {propertyName: 1}` throws |
| vocabularies/discriminator/index.ts:33 | 1 | `mapping` | test | `discriminator: {propertyName: "t", mapping: {}}` throws |
| vocabularies/discriminator/index.ts:69, 75 | 2 | `null` in `oneOf` | test | `oneOf: [null]`, `validateSchema: false`, throws |
| vocabularies/discriminator/index.ts:75 | 1 | subschema without `properties` | test | `oneOf: [{}]` throws |
| vocabularies/dynamic/dynamicRef.ts:15 | 1 | reference that is not a fragment | test | `{$dynamicRef: "http://e.com/x#a"}` throws |
| vocabularies/jtd/elements.ts:19 | 1 | — | held | decided with the maintainer |
| vocabularies/jtd/enum.ts:25 | 1 | enum in a loop | test | `new AjvJTD({loopEnum: 2})`, `{enum: ["a", "b"]}` |
| vocabularies/jtd/error.ts:18, 22 | 2 | error context without `parentSchema` | decision | Q2 |
| vocabularies/jtd/metadata.ts:19 | 1 | form keyword inside `metadata` | test | `{metadata: {type: "string"}}` throws |
| vocabularies/jtd/properties.ts:70 | 1 | — | held | decided with the maintainer |
| vocabularies/jtd/properties.ts:146 | 1 | `removeAdditional` in JTD | test | `new AjvJTD({removeAdditional: true})` removes `b` from `{a: "x", b: 1}` |
| vocabularies/jtd/properties.ts:171 | 1 | discriminator with more than 8 properties | test | mapping schema with 9 entries in `properties` |
| vocabularies/jtd/ref.ts:52 | 1 | inlined definition without `code.source` | test | `new AjvJTD().compile({definitions: {a: {type: "string"}}, ref: "a"})` |
| vocabularies/unevaluated/unevaluatedProperties.ts:78 | 1 | evaluated property that is not `true` | test | code keyword with `before: "unevaluatedProperties"` that sets `it.props = {a: undefined, b: true}` (Q8) |
| vocabularies/validation/enum.ts:21 | 1 | empty `enum` | test | Ajv2019 `{enum: []}` throws (Q9) |
| vocabularies/validation/required.ts:42 | 1 | required property defined | test | `strictRequired: true`, `{properties: {a: {}}, required: ["a"]}` |

### Arms excluded by `istanbul ignore`

| Arm | Case | Resolution | Input or change |
|---|---|---|---|
| core.ts:741 | compiled environment without `validate` | test | keyword `compile` that calls `ajv.compile` on its own parent schema |
| jtd.ts:83 | serializer absent after compilation | test | `validateSchema: false`, JTD keyword `compile` that calls `ajv.compileSerializer` on its own parent schema |
| jtd.ts:90 | parser absent after compilation | test | the same keyword calls `ajv.compileParser` |
| compile/validate/index.ts:479 | `schemaCode` not a name | test | code keyword with `schemaType` that calls `cxt.invalid$data()` without `$data` |
| compile/validate/keyword.ts:152 | keyword not in its definition | test | code keyword that constructs `new KeywordCxt(cxt.it, cxt.def, "other")` |
| vocabularies/validation/enum.ts:32 | schema not an array | structural | S8 |
| vocabularies/code.ts:138 | schema not an array | structural | S8 |
| vocabularies/jtd/enum.ts:31 | schema not an array | structural | S8 |
| vocabularies/applicator/allOf.ts:11 | schema not an array | structural | S8 |
| vocabularies/applicator/oneOf.ts:31 | schema not an array | structural | S8 |
| vocabularies/applicator/additionalProperties.ts:35 | `errsCount` absent | structural | S9 |
| vocabularies/unevaluated/unevaluatedProperties.ts:31 | `errsCount` absent | structural | S9 |
| compile/errors.ts:75 | `errsCount` absent | structural | S9 |

For the inputs of these 5 tests, Ajv throws "ajv implementation error" today.

## Changes by module

With each structural change, the result of every public input stays the same (Q1 a); exceptions are named.

| Id | Modules | Change | Arms |
|---|---|---|---|
| S1 | compile/codegen/index.ts, code.ts | When a name is replaced by its constant in `optimizeExpr`, the names of the constant are added to the counts. `UsedNames` values are typed `number`. `from[n]` in `addNames` and `subtractNames`, and `names[n]` in `subtractNames`, are read without `\|\| 0`. Generated code differs only where counts were short. | 3 |
| S2 | compile/index.ts | `SchemaEnv.localRefs` is required, and `{}` is set by the constructor when the argument holds none. `root.localRefs[ref]` is read in `resolveRef` without `?.`. | 1 |
| S3 | compile/index.ts, compile/jtd/parse.ts, compile/jtd/serialize.ts | Generated source is turned into a function, with the source logged on failure, by one function shared by `compileSchema`, `compileParser` and `compileSerializer`. | 2 |
| S4 | compile/resolve.ts | The defaults of `limit` in `inlineRef` and of `id` in `getFullPath` are removed; both values are passed by every caller, and `InstanceOptions.inlineRefs` is required. | 2 |
| S5 | compile/util.ts, compile/validate/index.ts | The schema parameter of `checkUnknownRules`, `schemaHasRules` and `schemaHasRulesButRef` is typed `AnySchemaObject`, and that of `schemaCxtHasRules` `SchemaObjCxt`; `it.schema` is passed explicitly in `checkKeywords`. Boolean schemas are excluded before every call. | 4 |
| S6 | compile/validate/dataType.ts, compile/validate/index.ts, applicator/additionalProperties.ts, applicator/contains.ts | Conditions already decided earlier are removed: `coerceTo` is filtered by the same condition in `coerceToTypes`; `schemaType` is made an array by `getJSONTypes`; in `additionalProperties`, always-valid schemas, `"all"` and `false` end at lines 38 and 73–83; in `contains`, `minContains: 0` without `maxContains` ends at line 46. With `strictSchema: "log"`, one repeated warning fewer is logged for an unknown keyword in an `additionalProperties` schema. | 4 |
| S7 | standalone/index.ts, compile/codegen/scope.ts | The source check of `validateCode` is moved into a function that returns the checked source, and its result is passed by every caller. The value checked in `ValueScope.scopeCode` is passed to `getCode` as a second argument, and `ref` is read from it in `refValidateCode`. | 2 |
| S8 | validation/enum.ts, code.ts, jtd/enum.ts, applicator/allOf.ts, applicator/oneOf.ts | The `Array.isArray` guards and their comments are removed: on these paths, without `$data`, a value that is not an array is rejected in the `KeywordCxt` constructor before the keyword code is run. | 5 |
| S9 | compile/validate/index.ts, compile/errors.ts, compile/validate/keyword.ts, applicator/additionalProperties.ts, unevaluated/unevaluatedProperties.ts | The `errsCount` of a `KeywordCxt` is read through one function, with the error of `reset()` thrown when it is absent. The function is used in `reset()`, in both keywords and at the call of `extendErrors`; the count is passed to `extendErrors` as an argument. The guards and their comments are removed. | 3 |

```mermaid
flowchart LR
  subgraph S1
    i["name replaced by its constant"] --> d["count of the name deleted"] --> a["names of the constant added"]
  end
  subgraph S3
    cs[compileSchema] --> mk["source to function, log on failure"]
    cp[compileParser] --> mk
    cz[compileSerializer] --> mk
  end
  subgraph S7
    sc["scopeCode checks the value"] -->|"getCode(name, value)"| rv[refValidateCode]
    ck["source check returns the source"] --> vc[validateCode]
  end
  subgraph S9
    r["reset()"] --> ec["errsCount, or the error of reset()"]
    ap[additionalProperties] --> ec
    up[unevaluatedProperties] --> ec
    fk["function keyword: extendErrors(count)"] --> ec
  end
```

## Tests

| Rule | Test |
|---|---|
| R1 | CI runs nyc on `dist` as built; the branch total equals the total of the variant `--source-map=false`. |
| R2 | The input of each test is in its title, and the input of every arm is listed in the inventory. Tests are added to spec/codegen.spec.ts, spec/ajv.spec.ts, spec/options/, spec/keyword.spec.ts, spec/resolve.spec.ts, spec/dynamic-ref.spec.ts, spec/jtd-schema.spec.ts, spec/jtd-timestamps.spec.ts, spec/standalone.spec.ts and spec/discriminator.spec.ts. |
| R3 | With each structural pull request, all existing tests pass, and the arm count drops by the number of removed arms. |
| R4 | CI fails on an `istanbul ignore` comment in `lib/`. |
| R5 | Arms of Q2 and Q4–Q10 are changed only after the answers are entered in part 2. |
| R6 | `lib/*.ts` files are listed in the lcov report. |
| R7 | nyc fails the job below 100% branches. |
| R8 | The submodule is pinned at 5441877, then at a commit of `main` at or after 5010d02. |

## Test suite

### Step 1: 5441877

The submodule pin is moved from e82bfdfa (2021-11-04) to 5441877 (2026-06-14), the last commit with `tests/draft*`; with the next commit, the move to `validation/tests` was started upstream. Branch `ep/test-suite-ci`, run 51380458839:

- In `spec/json-schema.spec.ts`, `remotes/` without the draft folders and `remotes/<draft>` are loaded at `http://localhost:1234/`.
- Tests of json-schema.spec.ts: 5480 today; 7944 at 5441877, 595 of them skipped.
- 5 arms more are run: `compile/index.ts:186`, `compile/validate/index.ts:216, 517`, `vocabularies/dynamic/dynamicRef.ts:15`, `vocabularies/validation/enum.ts:21`.
- 11 skip entries of draft 2020-12 `dynamicRef` match no case, because the cases were renamed upstream; 15 of the failures are tests of the renamed cases.

Failing tests by class:

| Class | draft6 | draft7 | 2019-09 | 2020-12 | Total |
|---|---|---|---|---|---|
| optional/format: implementations of ajv-formats | 31 | 60 | 63 | 63 | 217 |
| Ajv defect | 0 | 0 | 4 | 18 | 22 |
| empty `enum` (Q9) | 0 | 0 | 6 | 6 | 12 |
| `format` asserts by default | 0 | 0 | 0 | 15 | 15 |
| `$vocabulary` unsupported | 0 | 0 | 1 | 1 | 2 |
| unsupported optional feature: bignum, cross-draft, optional/dynamicRef | 1 | 3 | 4 | 3 | 11 |
| suite change: skipped file moved to optional/unknownKeyword | 3 | 3 | 3 | 3 | 12 |
| suite change: skipped cases renamed | 0 | 0 | 0 | 15 | 15 |
| suite change: expectation reversed | 0 | 0 | 3 | 3 | 6 |
| decided with the maintainer | 5 | 5 | 5 | 5 | 20 |
| Total | 40 | 71 | 89 | 132 | 332 |

Ajv defects:

| Draft | File | Case | Failing tests |
|---|---|---|---|
| 2019-09, 2020-12 | ref | URN ref with nested pointer ref | 2 + 2 |
| 2019-09, 2020-12 | unevaluatedItems | unevaluatedItems with nested items | 2 + 2 |
| 2020-12 | dynamicRef | $dynamicRef avoids the root of each schema, but scopes are still registered | 2 |
| 2020-12 | dynamicRef | $ref to $dynamicRef finds detached $dynamicAnchor | 2 |
| 2020-12 | dynamicRef | multiple dynamic paths to the $dynamicRef keyword | 2 |
| 2020-12 | dynamicRef | $dynamicRef points to a boolean schema | 1 |
| 2020-12 | dynamicRef | $dynamicRef skips over intermediate resources - direct reference | 1 |
| 2020-12 | dynamicRef | A $dynamicRef without anchor in fragment behaves identical to $ref | 1 |
| 2020-12 | unevaluatedItems, unevaluatedProperties | ... with $dynamicRef | 2 + 2 |
| 2020-12 | unevaluatedItems | unevaluatedItems with minContains = 0 | 1 |

The expectation of "unevaluatedItems can see annotations from if without then and else", "unevaluatedProperties can see annotations from if without then and else" and "unevaluatedProperties with if/then/else, then not defined" was reversed upstream. In step 1, every failing test is added to the skip lists, one list per class.

### Step 2: validation/tests

At 5010d02 (2026-12-22):

| Dialect | Required cases | Required tests | Optional cases | Cases with `externalSchemas` |
|---|---|---|---|---|
| 6 | 286 | 1300 | 35 | 16 |
| 7 | 327 | 1771 | 47 | 18 |
| 2019 | 448 | 2175 | 56 | 21 |
| 2020 | 464 | 2217 | 63 | 28 |

```mermaid
flowchart TD
  F["validation/tests/**/*.json, without proposals/"] --> C{"compatibility matches the dialect?"}
  C -->|no| S[skip]
  C -->|yes| T{"tags"}
  T -->|format-annotation| A["instances with validateFormats: false"]
  T -->|format-assertion or none| B["instances with ajv-formats"]
  A --> E["add externalSchemas to each instance"]
  B --> E
  E --> R["run the tests of the case"]
  R --> X["remove externalSchemas"]
```

- In `scripts/jsontests.js`, the cases of `validation/tests` are read, and those whose `compatibility` matches 6, 7, 2019 or 2020 by the algorithm of `validation/README.md` are kept.
- Hooks of json-schema-test 2.0.0 run after each test, with none before a case; the cases are therefore run with mocha in `spec/json-schema.spec.ts`, with the existing instances and hooks.
- Skip entries are carried over by case description.

## CI time

Per Node.js job; today `test-ci` takes 66–102 s and a job 125–197 s (run 51320706593 on ajv-validator/ajv).

| Part | Added | Evidence |
|---|---|---|
| Report on `lib/*.ts` | within the spread of the samples | run 51382947041, 2 attempts |
| Tests of 128 arms | not measured: type checks were off in the probe runs, so their times are not comparable | — |
| Step 1 of the suite | json-schema.spec.ts +7 to +10 s; nyc test-spec +8 to +20 s | run 51380458839, 2 attempts |
| Step 2 of the suite | not measured; 7463 required tests at 5010d02 | counts above |
| Structural changes | none measured; fewer arms | — |
| 100% check | none measured | — |

## Order of work

```mermaid
flowchart LR
  P1["1 ci: coverage on lib/*.ts"] --> P9
  P2["2 test: suite 5441877"] --> P9
  P2 --> P10["10 test: suite validation/tests"]
  P3["3 test: codegen, scope"] --> P9
  P4["4 test: core API, options, keywords"] --> P9
  P5["5 test: refs, $data, evaluated"] --> P9
  P6["6 test: JTD, standalone, discriminator"] --> P9
  P7["7 refactor: S1–S9"] --> P9
  P8["8 answers of Q2, Q4–Q10"] --> P9
  P9["9 ci: 100% branches"]
```

CI passes on each pull request alone. Pull request 9 is merged after the 2 held arms are decided.
