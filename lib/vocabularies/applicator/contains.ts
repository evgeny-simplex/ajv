import type {
  CodeKeywordDefinition,
  KeywordErrorDefinition,
  ErrorObject,
  AnySchema,
} from "../../types"
import type {KeywordCxt} from "../../compile/validate"
import type {ContainsItems} from "../../compile"
import {_, str, Name} from "../../compile/codegen"
import {alwaysValidSchema, checkStrictMode, Type} from "../../compile/util"

export type ContainsError = ErrorObject<
  "contains",
  {minContains: number; maxContains?: number},
  AnySchema
>

const error: KeywordErrorDefinition = {
  message: ({params: {min, max}}) =>
    max === undefined
      ? str`must contain at least ${min} valid item(s)`
      : str`must contain at least ${min} and no more than ${max} valid item(s)`,
  params: ({params: {min, max}}) =>
    max === undefined ? _`{minContains: ${min}}` : _`{minContains: ${min}, maxContains: ${max}}`,
}

const def: CodeKeywordDefinition = {
  keyword: "contains",
  type: "array",
  schemaType: ["object", "boolean"],
  before: "uniqueItems",
  trackErrors: true,
  error,
  code(cxt: KeywordCxt) {
    const {gen, schema, parentSchema, data, it} = cxt
    let min: number
    let max: number | undefined
    const {minContains, maxContains} = parentSchema
    if (it.opts.next) {
      min = minContains === undefined ? 1 : minContains
      max = maxContains
    } else {
      min = 1
    }
    const len = gen.const("len", _`${data}.length`)
    cxt.setParams({min, max})
    const recordItems = it.opts.unevaluated && it.itemsRead && it.items !== true
    if (max === undefined && min === 0) {
      checkStrictMode(it, `"minContains" == 0 without "maxContains": "contains" keyword ignored`)
      if (recordItems) recordMatchingItems()
      return
    }
    if (max !== undefined && min > max) {
      checkStrictMode(it, `"minContains" > "maxContains" is always invalid`)
      cxt.fail()
      return
    }
    if (alwaysValidSchema(it, schema)) {
      let cond = _`${len} >= ${min}`
      if (max !== undefined) cond = _`${cond} && ${len} <= ${max}`
      cxt.pass(cond)
      it.items = true
      return
    }

    const entry = recordContains()
    const valid = gen.name("valid")
    if (entry?.first) {
      const firstMatch = entry.first
      validateItems(valid, (i) => gen.if(valid, () => gen.assign(firstMatch, i).break()))
    } else if (max === undefined && min === 1) {
      validateItems(valid, () => gen.if(valid, () => gen.break()))
    } else if (min === 0) {
      gen.let(valid, true)
      if (max !== undefined) gen.if(_`${data}.length > 0`, validateItemsWithCount)
    } else {
      gen.let(valid, false)
      validateItemsWithCount()
    }
    cxt.result(valid, () => cxt.reset())

    function validateItemsWithCount(): void {
      const schValid = gen.name("_valid")
      const count = gen.let("count", 0)
      if (entry?.bits && entry.scanned) {
        validateItemsWithBits(schValid, count, entry.bits, entry.scanned)
      } else {
        validateItems(schValid, () => gen.if(schValid, () => checkLimits(count)))
      }
    }

    function validateItemsWithBits(schValid: Name, count: Name, bits: Name, scanned: Name): void {
      validateItems(schValid, (i) => {
        gen.assign(scanned, i)
        gen.if(schValid, () => {
          gen.if(_`${i} < 31`, () => gen.code(_`${bits} |= 1 << ${i}`))
          checkLimits(count)
        })
      })
    }

    function recordContains(): ContainsItems | undefined {
      if (!recordItems) {
        it.items = true
        return undefined
      }
      const c: ContainsItems = {cxt, applies: true}
      if (max === undefined && min === 1) {
        c.first = gen.var("first", len)
      } else {
        c.bits = gen.var("bits", 0)
        c.scanned = gen.var("scanned", -1)
      }
      it.containsItems = [...(it.containsItems || []), c]
      return c
    }

    function recordMatchingItems(): void {
      it.containsItems = [...(it.containsItems || []), {cxt, applies: true}]
    }

    function validateItems(_valid: Name, block: (i: Name) => void): void {
      gen.forRange("i", 0, len, (i) => {
        cxt.subschema(
          {
            keyword: "contains",
            dataProp: i,
            dataPropType: Type.Num,
            compositeRule: true,
          },
          _valid
        )
        block(i)
      })
    }

    function checkLimits(count: Name): void {
      gen.code(_`${count}++`)
      if (max === undefined) {
        gen.if(_`${count} >= ${min}`, () => gen.assign(valid, true).break())
      } else {
        gen.if(_`${count} > ${max}`, () => gen.assign(valid, false).break())
        if (min === 1) gen.assign(valid, true)
        else gen.if(_`${count} >= ${min}`, () => gen.assign(valid, true))
      }
    }
  },
}

export default def
