import _Ajv from "./ajv"
import _Ajv2019 from "./ajv2019"
import _Ajv2020 from "./ajv2020"
import AjvJTD from "./ajv_jtd"
import standaloneCode from "../dist/standalone"
import AjvPack from "../dist/standalone/instance"
import {_, str, nil, strConcat, CodeGen, Name, Scope, ValueScope} from "../dist/compile/codegen"
import discriminator from "../dist/vocabularies/discriminator"
import {getData, KeywordCxt} from "../dist/compile/validate"
import * as fs from "fs"

const results: Record<string, unknown> = {}

function probe(name: string, f: () => unknown): void {
  it(name, async () => {
    try {
      results[name] = {ok: await f()}
    } catch (e) {
      results[name] = {error: (e as Error).message}
    }
  })
}

describe("coverage probes", function () {
  this.timeout(20000)

  after(() => {
    fs.mkdirSync("results", {recursive: true})
    fs.writeFileSync("results/probes.json", JSON.stringify(results, null, 2))
  })

  probe("2019 meta false", () => new _Ajv2019({meta: false, logger: false}).validateSchema({type: "string"}))

  probe("2020 meta false", () => new _Ajv2020({meta: false, logger: false}).validateSchema({type: "string"}))

  probe("2020 discriminator", () => {
    const v = new _Ajv2020({discriminator: true}).compile({
      type: "object",
      discriminator: {propertyName: "t"},
      required: ["t"],
      oneOf: [{properties: {t: {const: "a"}}}, {properties: {t: {const: "b"}}}],
    })
    return [v({t: "a"}), v({t: "c"})]
  })

  probe("2020 $data", () => Object.keys(new _Ajv2020({$data: true}).schemas).length)

  probe("jtd meta false", () => new AjvJTD({meta: false, logger: false}).validateSchema({type: "string"}))

  probe("options strictSchema strictNumbers messages schemaId", () => {
    const ajv = new _Ajv({strictSchema: false, strictNumbers: false, messages: false, schemaId: "$id"})
    const v: any = ajv.compile({type: "number", unknownKeyword: 1})
    return [v(NaN), v("x"), JSON.stringify(v.errors)]
  })

  probe("schemaId id with $data", () => Object.keys(new _Ajv({schemaId: "id", $data: true}).schemas))

  probe("loadSchema adds the schema", async () => {
    const remote = {type: "string"}
    const ajv: any = new _Ajv({
      loadSchema: async (uri: string) => {
        ajv.addSchema(remote, uri)
        return remote
      },
    })
    const v = await ajv.compileAsync({$id: "http://e.com/la.json", $ref: "lr.json"})
    return [v("a"), v(1)]
  })

  probe("removeSchema number", () => new _Ajv().removeSchema(1 as any))

  probe("addKeyword object and definition", () =>
    new _Ajv().addKeyword({keyword: "k1"} as any, {keyword: "k1"} as any)
  )

  probe("addKeyword empty keyword array", () => new _Ajv().addKeyword({keyword: []}))

  probe("errorsText null", () => new _Ajv().errorsText(null))

  probe("$dataMetaSchema boolean rule", () => {
    const ajv: any = new _Ajv()
    ajv.RULES.all.fakeKeyword = true
    return JSON.stringify(ajv.$dataMetaSchema({properties: {}}, ["/properties"]))
  })

  probe("formats option undefined", () => Object.keys(new _Ajv({formats: {f: undefined}}).formats))

  probe("keywords map with keyword", () => {
    const ajv = new _Ajv({keywords: {kx: {keyword: "kx"}} as any, logger: false})
    return ajv.compile({kx: 1})(1)
  })

  probe("post with type", () =>
    new _Ajv().addKeyword({keyword: "kp", type: "object", post: true, validate: () => true} as any)
  )

  probe("post", () => {
    const ajv = new _Ajv()
    ajv.addKeyword({keyword: "kp2", post: true, validate: () => true} as any)
    return ajv.compile({kp2: true})(1)
  })

  probe("before missing keyword", () => {
    const ajv = new _Ajv({logger: false})
    ajv.addKeyword({keyword: "kb", before: "nonexistent", validate: () => true})
    return ajv.compile({kb: true})(1)
  })

  probe("$data keyword without schemaType", () => {
    const ajv = new _Ajv({$data: true})
    ajv.addKeyword({keyword: "kdata", $data: true, metaSchema: {type: "boolean"}, validate: () => true})
    const v: any = ajv.compile({properties: {a: {}, b: {kdata: {$data: "1/a"}}}})
    return [v({a: true, b: 1}), v({a: 5, b: 1}), JSON.stringify(v.errors)]
  })

  probe("getSchema fragment with addUsedSchema false", () => {
    const ajv = new _Ajv({addUsedSchema: false})
    ajv.compile({
      $id: "http://e.com/root2.json",
      definitions: {inner: {$id: "http://e.com/inner2.json", type: "string"}},
    })
    return String(ajv.getSchema("http://e.com/inner2.json#/type"))
  })

  probe("pointer into boolean schema", () =>
    new _Ajv().compile({definitions: {a: true}, $ref: "#/definitions/a/b"})
  )

  probe("reference to the root through its key", () => {
    const ajv = new _Ajv({inlineRefs: false})
    ajv.addSchema(
      {$id: "http://e.com/a3.json", type: "object", definitions: {x: {$ref: "http://e.com/b3.json"}}},
      "http://e.com/b3.json"
    )
    const v = ajv.compile({$ref: "http://e.com/a3.json#/definitions/x"})
    return [v({}), v(1)]
  })

  probe("$id equal to its JSON pointer", () => {
    const v = new _Ajv().compile({
      $id: "http://e.com/p.json",
      definitions: {x: {$id: "http://e.com/p.json#/definitions/x", type: "string"}},
      $ref: "#/definitions/x",
    })
    return [v("a"), v(1)]
  })

  probe("invalid anchor", () => new _Ajv().compile({definitions: {a: {$anchor: "-bad"}}}))

  probe("$comment not a function", () => {
    const v = new _Ajv({$comment: "x" as any}).compile({$comment: "c", type: "string"})
    return v("a")
  })

  probe("reset without trackErrors", () => {
    const ajv = new _Ajv()
    ajv.addKeyword({keyword: "kr", code: (cxt) => cxt.reset()})
    return ajv.compile({kr: true})
  })

  probe("check$data without arguments", () => {
    const ajv = new _Ajv()
    ajv.addKeyword({keyword: "kd", code: (cxt) => cxt.check$data()})
    return ajv.compile({kd: 1})(1)
  })

  probe("$data empty pointer", () => new _Ajv({$data: true}).compile({const: {$data: ""}})(5))

  probe("$data invalid absolute pointer", () =>
    new _Ajv({$data: true, validateSchema: false}).compile({const: {$data: "/a~2"}})
  )

  probe("$data invalid relative pointer", () =>
    new _Ajv({$data: true, validateSchema: false}).compile({const: {$data: "x"}})
  )

  probe("$data index above root", () => new _Ajv({$data: true}).compile({const: {$data: "1#"}}))

  probe("$data data above root", () =>
    new _Ajv({$data: true}).compile({properties: {b: {const: {$data: "2/a"}}}})
  )

  probe("macro with validateSchema false", () => {
    const ajv = new _Ajv({validateSchema: false})
    ajv.addKeyword({keyword: "km", macro: () => ({type: "string"})})
    return ajv.compile({km: true})(1)
  })

  probe("modifying keyword without errors", () => {
    const ajv = new _Ajv()
    ajv.addKeyword({keyword: "kmod", modifying: true, errors: false, validate: () => true})
    return ajv.compile({properties: {a: {kmod: true}}})({a: 1})
  })

  probe("compile returns undefined", () => {
    const ajv = new _Ajv()
    ajv.addKeyword({keyword: "kc", compile: () => undefined as any})
    return ajv.compile({kc: 1})
  })

  probe("keyword metaSchema invalid with log", () => {
    const ajv = new _Ajv({validateSchema: "log", logger: false})
    ajv.addKeyword({keyword: "kl", metaSchema: {type: "string"}, validate: () => true})
    return ajv.compile({kl: 1})(1)
  })

  function subschemaKeyword(name: string, args: (cxt: any) => any): () => unknown {
    return () => {
      const ajv = new _Ajv()
      ajv.addKeyword({
        keyword: name,
        code(cxt) {
          cxt.subschema(args(cxt), cxt.gen.name("valid"))
        },
      })
      return ajv.compile({[name]: {}})(1)
    }
  }

  probe("subschema keyword and schema", subschemaKeyword("ks1", () => ({keyword: "ks1", schema: {}})))

  probe("subschema without keyword and schema", subschemaKeyword("ks2", () => ({})))

  probe("subschema schema without paths", subschemaKeyword("ks3", () => ({schema: {}})))

  probe(
    "subschema data and dataProp",
    subschemaKeyword("ks4", (cxt) => ({keyword: "ks4", data: _`${cxt.data}.a`, dataProp: "a"}))
  )

  probe(
    "subschema data code",
    subschemaKeyword("ks5", (cxt) => ({keyword: "ks5", data: _`${cxt.data}.a`}))
  )

  probe("str starting with a number", () => str`${1}x`.toString())

  probe("strConcat empty first", () => strConcat(nil, _`"a"`).toString())

  function codeGen(): CodeGen {
    return new CodeGen(new ValueScope({scope: {}}))
  }

  probe("empty code removed", () => {
    const gen = codeGen()
    gen.code(_``)
    gen.optimize()
    return gen.toString()
  })

  probe("else if true becomes else", () => {
    const gen = codeGen()
    gen.if(_`a`).elseIf(true).code(_`b`).endIf()
    gen.optimize()
    return gen.toString()
  })

  probe("for loop with unused body removed", () => {
    const gen = codeGen()
    gen.for(_`;;`, () => gen.const("x", 1))
    gen.optimize()
    return gen.toString()
  })

  probe("return without node", () => codeGen().return(() => undefined))

  probe("try without catch and finally", () => codeGen().try(_`a`))

  probe("endBlock outside block", () => codeGen().endBlock())

  probe("block node count", () => codeGen().block(() => codeGen(), 1))

  probe("endFunc outside func", () => codeGen().endFunc())

  probe("Scope without options", () => new Scope().name("x").toString())

  probe("prefix of parent scope", () =>
    new CodeGen(new ValueScope({scope: {}, prefixes: new Set(["p"])})).name("p")
  )

  probe("scopeValue without ref", () => codeGen().scopeValue("p", {ref: undefined}))

  probe("getScopeValue unknown prefix", () => String(codeGen().getScopeValue("p", 1)))

  probe("ValueScope scopeRefs and scopeCode defaults", () => {
    const vs = new ValueScope({scope: {}})
    vs.value("p", {ref: 1, code: _`1`})
    return [vs.scopeRefs(new Name("scope")).toString(), vs.scopeCode().toString()]
  })

  probe("scopeRefs name without value", () => {
    const vs = new ValueScope({scope: {}})
    return vs.scopeRefs(new Name("scope"), {p: new Set([vs.name("p")])})
  })

  probe("scopeCode name without value", () => {
    const vs = new ValueScope({scope: {}})
    return vs.scopeCode({p: new Set([vs.name("p")])})
  })

  probe("scopeCode undefined set", () => new ValueScope({scope: {}}).scopeCode({p: undefined}).toString())

  probe("scopeCode value without code", () => {
    const vs = new ValueScope({scope: {}})
    vs.value("p", {ref: 1})
    return vs.scopeCode()
  })

  probe("top-level dynamic items", () => {
    const v: any = new _Ajv2019().compile({anyOf: [{items: [true]}, {items: [true, true]}]})
    return [v([1]), JSON.stringify(v.evaluated)]
  })

  probe("props evaluated before anyOf", () => {
    const v = new _Ajv2019().compile({
      $ref: "#/$defs/a",
      anyOf: [{}],
      $defs: {a: {additionalProperties: true}},
    })
    return v({a: 1})
  })

  probe("async empty schema", async () => {
    const v: any = new _Ajv().compile({$async: true})
    return await v(1)
  })

  probe("jtd parser missing ref", () => new AjvJTD().compileParser({ref: "missing"}))

  probe("jtd serializer missing ref", () => new AjvJTD().compileSerializer({ref: "missing"}))

  probe("jtd serializer overlap", () =>
    new AjvJTD().compileSerializer({
      properties: {a: {type: "string"}},
      optionalProperties: {a: {type: "string"}},
    })
  )

  probe("jtd serializer only additional properties", () =>
    new AjvJTD().compileSerializer({properties: {}, additionalProperties: true})({a: 1})
  )

  probe("jtd parser number at end", () => {
    const parse: any = new AjvJTD().compileParser({type: "float64"})
    return [String(parse("-")), parse.message]
  })

  probe("jtd parser unicode escape at end", () => {
    const parse: any = new AjvJTD().compileParser({type: "string"})
    return [String(parse('"\\u12')), parse.message]
  })

  probe("jtd serializer quote", () =>
    new AjvJTD().compileSerializer({type: "string"})('a"\u0001')
  )

  probe("jtd timestamps", () => {
    const v = new AjvJTD().compile({type: "timestamp"})
    return [
      "2020-02-29T00:00:00Z",
      "2019-02-29T00:00:00Z",
      "1900-02-29T00:00:00Z",
      "2000-02-29T00:00:00Z",
      "2021-04-31T00:00:00Z",
      "2021-4-01T00:00:00Z",
      "2021-01-01T1:00:00Z",
    ].map((t) => v(t))
  })

  probe("jtd loopEnum", () => new AjvJTD({loopEnum: 2}).compile({enum: ["a", "b"]})("b"))

  probe("jtd keyword in metadata", () => new AjvJTD().compile({metadata: {type: "string"}}))

  probe("jtd removeAdditional", () => {
    const data = {a: "x", b: 1}
    const valid = new AjvJTD({removeAdditional: true}).compile({properties: {a: {type: "string"}}})(data)
    return [valid, JSON.stringify(data)]
  })

  probe("jtd discriminator with many properties", () => {
    const props: Record<string, unknown> = {}
    for (let i = 0; i < 9; i++) props[`p${i}`] = {type: "string"}
    const v = new AjvJTD().compile({discriminator: "t", mapping: {x: {properties: props}}})
    const data: Record<string, unknown> = {t: "x"}
    for (let i = 0; i < 9; i++) data[`p${i}`] = "a"
    return [v(data), v({...data, q: 1})]
  })

  probe("jtd inline ref without source", () =>
    new AjvJTD().compile({definitions: {a: {type: "string"}}, ref: "a"})("x")
  )

  probe("standalone without code.source", () => standaloneCode(new _Ajv(), {}))

  probe("standalone missing id", () => standaloneCode(new _Ajv({code: {source: true}}), {x: "missing"}))

  probe("standalone function without source", () => {
    const ajv = new _Ajv()
    const v = ajv.compile({type: "string"})
    ajv.opts.code.source = true
    return standaloneCode(ajv, v)
  })

  probe("standalone keyword function without code", () => {
    const ajv = new _Ajv({code: {source: true}})
    ajv.addKeyword({keyword: "kv", validate: () => true})
    return standaloneCode(ajv, ajv.compile({kv: true}))
  })

  probe("AjvPack getSchema missing", () =>
    String(new AjvPack(new _Ajv({code: {source: true}})).getSchema("missing"))
  )

  probe("contains always valid with maxContains", () =>
    new _Ajv2019().compile({contains: true, maxContains: 1})([1, 2])
  )

  probe("dependencies __proto__ key", () =>
    new _Ajv().compile(JSON.parse('{"dependencies": {"__proto__": ["a"]}}'))({})
  )

  probe("keyword before $ref evaluates all", () => {
    const ajv = new _Ajv2019({inlineRefs: false})
    ajv.addKeyword({
      keyword: "kev",
      before: "$ref",
      code(cxt) {
        cxt.it.props = true
        cxt.it.items = true
      },
    })
    const v = ajv.compile({
      kev: true,
      $ref: "#/$defs/x",
      $defs: {x: {type: "object", properties: {a: {}}}},
      unevaluatedProperties: false,
    })
    return v({a: 1, b: 2})
  })

  probe("discriminator without option", () => {
    const ajv = new _Ajv()
    ajv.addKeyword(discriminator)
    return ajv.compile({
      type: "object",
      discriminator: {propertyName: "t"},
      required: ["t"],
      oneOf: [{properties: {t: {const: "a"}}}],
    })
  })

  probe("discriminator propertyName not string", () =>
    new _Ajv({discriminator: true}).compile({
      type: "object",
      discriminator: {propertyName: 1},
      oneOf: [{properties: {t: {const: "a"}}}],
    })
  )

  probe("discriminator mapping", () =>
    new _Ajv({discriminator: true}).compile({
      type: "object",
      discriminator: {propertyName: "t", mapping: {}},
      oneOf: [{properties: {t: {const: "a"}}}],
    })
  )

  probe("discriminator null subschema", () =>
    new _Ajv({discriminator: true, validateSchema: false}).compile({
      type: "object",
      discriminator: {propertyName: "t"},
      required: ["t"],
      oneOf: [null],
    })
  )

  probe("discriminator subschema without properties", () =>
    new _Ajv({discriminator: true}).compile({
      type: "object",
      discriminator: {propertyName: "t"},
      required: ["t"],
      oneOf: [{}],
    })
  )

  probe("dynamicRef with URI", () => new _Ajv2020().compile({$dynamicRef: "http://e.com/x#a"}))

  probe("empty enum", () => new _Ajv2019().compile({enum: []}))

  probe("strictRequired defined property", () =>
    new _Ajv({strictRequired: true}).compile({type: "object", properties: {a: {}}, required: ["a"]})({})
  )

  probe("lone high surrogate", () => new _Ajv().compile({maxLength: 1})("\uD800a"))

  probe("jtd boolean definition without inlining", () =>
    new AjvJTD({validateSchema: false, inlineRefs: false}).compile({
      definitions: {a: true},
      ref: "a",
    } as any)(1)
  )

  probe("functions after a failed compile of a referenced schema", () => {
    const ajv = new _Ajv({code: {source: true}})
    ajv.addSchema({$id: "http://e.com/b4.json", $ref: "http://e.com/e4.json"})
    ajv.addSchema({
      $id: "http://e.com/e4.json",
      allOf: [{$ref: "http://e.com/b4.json"}, {$ref: "http://e.com/missing4.json"}],
    })
    const out: unknown[] = []
    try {
      ajv.getSchema("http://e.com/e4.json")
    } catch (e) {
      out.push((e as Error).message)
    }
    const b: any = ajv.getSchema("http://e.com/b4.json")
    out.push(typeof b)
    try {
      out.push(b(1))
    } catch (e) {
      out.push((e as Error).message)
    }
    try {
      out.push(standaloneCode(ajv, b).length)
    } catch (e) {
      out.push((e as Error).message)
    }
    return out
  })

  probe("standalone code during compilation", () => {
    const ajv = new _Ajv({code: {source: true}})
    const out: unknown[] = []
    ajv.addKeyword({
      keyword: "kstandalone",
      compile: () => {
        try {
          out.push(standaloneCode(ajv, ajv.getSchema("http://e.com/b5.json")).length)
        } catch (e) {
          out.push((e as Error).message)
        }
        return () => true
      },
    })
    ajv.addSchema({$id: "http://e.com/b5.json", $ref: "http://e.com/e5.json"})
    ajv.addSchema({
      $id: "http://e.com/e5.json",
      allOf: [{$ref: "http://e.com/b5.json"}, {kstandalone: true}],
    })
    ajv.getSchema("http://e.com/e5.json")
    return out
  })

  probe("evaluated property with undefined value", () => {
    const ajv = new _Ajv2019()
    ajv.addKeyword({
      keyword: "kundef",
      type: "object",
      before: "unevaluatedProperties",
      code(cxt) {
        cxt.it.props = {a: undefined}
      },
    })
    const v = ajv.compile({kundef: true, unevaluatedProperties: false})
    return [v({}), v({a: 1})]
  })

  probe("getData with empty pointer", () => {
    const ajv = new _Ajv()
    ajv.addKeyword({
      keyword: "kroot",
      code(cxt) {
        cxt.pass(_`${getData("", cxt.it)} !== undefined`)
      },
    })
    return ajv.compile({kroot: true})(1)
  })

  function jtdKeywordCompiling(compileOther: (ajv: AjvJTD, schema: any) => unknown): () => unknown {
    return () => {
      const ajv = new AjvJTD({validateSchema: false})
      const schema = {properties: {a: {type: "string"}}, kjtd: true}
      const out: unknown[] = []
      ajv.addKeyword({
        keyword: "kjtd",
        compile: () => {
          try {
            out.push(typeof compileOther(ajv, schema))
          } catch (e) {
            out.push((e as Error).message)
          }
          return () => true
        },
      })
      try {
        out.push(typeof ajv.compile(schema))
      } catch (e) {
        out.push((e as Error).message)
      }
      return out
    }
  }

  probe(
    "compileSerializer while the schema compiles",
    jtdKeywordCompiling((ajv, schema) => ajv.compileSerializer(schema))
  )

  probe(
    "compileParser while the schema compiles",
    jtdKeywordCompiling((ajv, schema) => ajv.compileParser(schema))
  )

  function evaluatedProps(props: Record<string, true | undefined>): () => unknown {
    return () => {
      const ajv = new _Ajv2019()
      ajv.addKeyword({
        keyword: "kprops",
        type: "object",
        before: "unevaluatedProperties",
        code(cxt) {
          cxt.it.props = props
        },
      })
      const v = ajv.compile({kprops: true, unevaluatedProperties: false})
      return [v({b: 1}), v({a: 1})]
    }
  }

  probe("evaluated properties with an undefined value", evaluatedProps({a: undefined, b: true}))

  probe("evaluated properties empty", evaluatedProps({}))

  probe("invalid$data without $data", () => {
    const ajv = new _Ajv()
    ajv.addKeyword({keyword: "kinv", schemaType: "number", code: (cxt) => cxt.fail(cxt.invalid$data())})
    return ajv.compile({kinv: 1})
  })

  probe("KeywordCxt with another keyword", () => {
    const ajv = new _Ajv()
    ajv.addKeyword({
      keyword: "kother",
      code(cxt) {
        new KeywordCxt(cxt.it, cxt.def, "kdifferent")
      },
    })
    return ajv.compile({kother: true})
  })

  probe("compile of a schema while it compiles", () => {
    const ajv = new _Ajv()
    const schema = {kself: true}
    ajv.addKeyword({
      keyword: "kself",
      compile: () => {
        ajv.compile(schema)
        return () => true
      },
    })
    return ajv.compile(schema)
  })
})
