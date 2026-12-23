# Data keys named like Object.prototype members

## Problem

Validation results depend on whether a data key is the name of an `Object.prototype` member, such as
`__proto__`, `constructor`, `toString` or `hasOwnProperty`:

- `unevaluatedProperties` accepts such keys when evaluated properties are tracked at run time, with
  `patternProperties`, `dependentSchemas`, `anyOf`, `oneOf`, `if` or `$ref`, also with `ownProperties: true`. The
  tracker is created as `{}` (lib/compile/util.ts:131, 139, 162) and read as `props[key]`
  (lib/vocabularies/unevaluated/unevaluatedProperties.ts:72). #2685
- `uniqueItems` with scalar item types including `string` accepts a repeated `"__proto__"`, and with several item
  types a repeated `"__proto_"`, which the suffix `"_"` of string items turns into `"__proto__"`. The index of seen
  items is created as `{}` (lib/vocabularies/validation/uniqueItems.ts:49), and `indices["__proto__"] = i` is
  ignored. #2696
- `unevaluatedProperties` accepts such keys after `$ref` to a schema that is being compiled, `$dynamicRef` and
  `$recursiveRef`. The evaluated properties of the called function are read at run time as its record
  `validate.evaluated.props`, a plain object, and used as the tracker (lib/vocabularies/core/ref.ts:112-113,
  lib/compile/util.ts:108).
- `unevaluatedProperties` reports a property named `__proto__` that `properties` evaluates. The static record of
  evaluated properties is created by `toHash` as `{}` (lib/compile/util.ts:9), and `hash["__proto__"] = true` is
  ignored.
- `uniqueItems`, `enum` and `const` throw a TypeError for objects with a `valueOf` or `toString` property that is
  not a function, and treat equal objects with an object-valued `constructor` property as different.
  lib/runtime/equal.ts re-exports `fast-deep-equal`, which reads `constructor`, `valueOf` and `toString` from the
  compared objects and calls `valueOf` and `toString`. Objects without a prototype throw a TypeError. #2624

## Change

A map keyed by data is created from one shared object without a prototype, so that only entries set by validation
are found in it. Equality runs the checks of `fast-deep-equal` on the objects, and reads `constructor`, `valueOf` and
`toString` from their prototypes for different constructors, a RegExp, or a `valueOf` or `toString` other than that
of `Object.prototype`.

| File | Change |
|---|---|
| lib/compile/util.ts | `emptyHash(gen)`: code `Object.create(obj)`, with `obj = Object.create(null)` in the external scope; the tracker of evaluated properties created with it at its three creation sites |
| lib/vocabularies/validation/uniqueItems.ts | the index of seen items created with `emptyHash` when the item types include `string`; `{}` for number, integer, boolean and null items |
| lib/compile/util.ts | `toHash`: the hash created without a prototype, so that a `__proto__` key is kept |
| lib/compile/index.ts | the static record of evaluated properties, `validate.evaluated.props`, created without a prototype, also in standalone code, where it is parsed from JSON so that a `__proto__` key is kept; `SchemaEnv.sharedProps`: whether the dynamic record of the compiled function may be the record of another function |
| lib/compile/util.ts, lib/vocabularies/core/ref.ts | `SharedPropsName`: the variable that holds the record of a called function, read at run time, when the record may be shared: the callee is being compiled, the reference is `$dynamicRef` or `$recursiveRef`, or the callee's own record is shared |
| lib/compile/util.ts | `writableProps(gen, props)`: before properties are added to a `SharedPropsName` in `mergeNames` and `mergeToName`, its value is copied into an object created with `emptyHash`, so that the record of the called function is kept unchanged by validation |
| lib/vocabularies/applicator/patternProperties.ts | a `SharedPropsName` that is not `true` copied with `writableProps` before the loop, which records a matching property only when it is not `true`; the tracker created only when evaluated properties are tracked (option `unevaluated`), so that the code for draft-07 is unchanged |
| lib/runtime/equal.ts | the checks of `equal` of `fast-deep-equal` 3.1.3, with all keys compared before the values; for different constructors of two arrays or of two other objects, a RegExp, or a `valueOf` or `toString` other than that of `Object.prototype`, `equalByPrototype` reads these members from the prototypes; objects without a prototype compared by their properties |
| lib/compile/resolve.ts | `equal` imported from lib/runtime/equal.ts |
| package.json | `fast-deep-equal` removed from dependencies |
| docs/options.md | `ownProperties`: the option also restricts the presence checks of keywords to own properties, except for a property with a `default` with the option `useDefaults` |
| spec/issues/prototype_named_keys.spec.ts | each site with every `Object.prototype` member name as a data key, also as a property of `properties`; equality of values other than JSON |
| spec/issues/referenced_evaluated_properties.spec.ts | the record of evaluated properties of a schema referenced by `$ref`, also inside `anyOf`, and by `$dynamicRef`, before and after a validation that evaluates more properties with `if`, `then`, `properties`, `patternProperties`, `anyOf` and `allOf`; `patternProperties` after a record that is undefined or `true` |

Equality results are unchanged for objects without own `constructor`, `valueOf` and `toString` properties, such as
Dates, RegExps, boxed values, typed arrays and class instances.

```mermaid
flowchart LR
  key["data key: toString"] --> map{"map created with"}
  map -- "{} (before)" --> proto["Object.prototype.toString found"] --> wrong["key treated as evaluated or seen"]
  map -- "Object.create(obj) (after)" --> own["only entries set by validation"] --> right["key evaluated or seen only when recorded"]
```

```mermaid
flowchart TD
  call["dynamic read of a callee's record: $ref, $dynamicRef, $recursiveRef"] --> owned{"callee compiled, record not shared?"}
  owned -- "yes" --> name["props: Name, written in place, as on master"]
  owned -- "no" --> shared["props: SharedPropsName"]
  record["static record, created without a prototype"] -.-> shared
  shared --> next{"next use of props"}
  next -- "unevaluatedProperties reads props[key]" --> done["record read without a copy"]
  next -- "mergeNames, mergeToName, patternProperties add properties" --> copy["props = Object.assign(Object.create(obj), props)"] --> write["properties added to the copy"]
```

```mermaid
flowchart TD
  pair[two objects] --> fast{"checks of fast-deep-equal on the objects"}
  fast -- "same constructor, array" --> items[compare items]
  fast -- "same constructor, valueOf and toString of Object.prototype" --> props[compare own properties]
  fast -- "different constructors, one array" --> diff[different]
  fast -- "different constructors, both arrays or both not, RegExp, or other valueOf or toString" --> proto{"equalByPrototype: prototypes"}
  proto -- "both null" --> props
  proto -- "one null" --> diff
  proto -- "constructors of the prototypes differ" --> diff
  proto -- "same constructor" --> kind{"from the prototype"}
  kind -- "array" --> items
  kind -- "RegExp" --> rx[compare source and flags]
  kind -- "valueOf other than Object.prototype.valueOf" --> vo["compare results of that valueOf"]
  kind -- "toString other than Object.prototype.toString" --> ts["compare results of that toString"]
  kind -- "otherwise" --> props
```

## Related

- JTD `compileParser`: #2614.
