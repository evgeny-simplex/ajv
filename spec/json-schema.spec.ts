import type Ajv from "../dist/core"
import _Ajv from "./ajv"
import _Ajv2019 from "./ajv2019"
import _Ajv2020 from "./ajv2020"
import getAjvInstances from "./ajv_instances"
import {withStandalone} from "./ajv_standalone"
import * as jsonSchemaTest from "json-schema-test"
import options from "./ajv_options"
import {afterError, afterEach} from "./after_test"
import ajvFormats from "ajv-formats"
import * as draft6MetaSchema from "../dist/refs/json-schema-draft-06.json"
import {toHash} from "../dist/compile/util"
import chai from "./chai"
import * as fs from "fs"
import * as path from "path"

const REMOTES_DIR = path.join(__dirname, "JSON-Schema-Test-Suite/remotes")
const DRAFT_DIR = /^(draft|v1$)/

function getRemotes(draftDir: string): Record<string, unknown> {
  const remotes: Record<string, unknown> = {}
  addDir("", true)
  addDir(draftDir, false)
  return remotes

  function addDir(dir: string, root: boolean): void {
    for (const entry of fs.readdirSync(path.join(REMOTES_DIR, dir), {withFileTypes: true})) {
      const rel = dir ? `${dir}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        if (!(root && DRAFT_DIR.test(entry.name))) addDir(rel, false)
      } else if (entry.name.endsWith(".json")) {
        remotes[`http://localhost:1234/${rel}`] = JSON.parse(
          fs.readFileSync(path.join(REMOTES_DIR, rel), "utf8")
        )
      }
    }
  }
}

const SKIP_FORMATS = ["idn-email", "idn-hostname", "iri", "iri-reference"]
const SKIP_FORMAT_TESTS = SKIP_FORMATS.map((f) => `optional/format/${f}`)
const SKIP_DRAFT7 = [
  "optional/content",
  "optional/float-overflow",
  "unknownKeyword",
  ...SKIP_FORMAT_TESTS,
]

runTest({
  instances: getAjvInstances(_Ajv, options, {
    meta: false,
    strict: false,
    ignoreKeywordsWithRef: true,
  }),
  draft: 6,
  tests: skipTestCases(require("./_json/draft6"), {
    ref: {
      "$ref prevents a sibling $id from changing the base uri": [
        "$ref resolves to /definitions/base_foo, data does not validate",
        "$ref resolves to /definitions/base_foo, data validates",
      ],
    },
  }),
  remotes: getRemotes("draft6"),
  skip: ["optional/float-overflow", "unknownKeyword"],
})

runTest({
  instances: getAjvInstances(_Ajv, options, {
    strict: false,
    ignoreKeywordsWithRef: true,
    formats: toHash(SKIP_FORMATS),
  }),
  draft: 7,
  tests: skipTestCases(require("./_json/draft7"), {
    ref: {
      "$ref prevents a sibling $id from changing the base uri": [
        "$ref resolves to /definitions/base_foo, data does not validate",
        "$ref resolves to /definitions/base_foo, data validates",
      ],
    },
  }),
  remotes: getRemotes("draft7"),
  skip: SKIP_DRAFT7,
})

runTest({
  instances: getAjvInstances(_Ajv2019, options, {
    strict: false,
    formats: toHash(SKIP_FORMATS),
  }),
  draft: 2019,
  tests: skipTestCases(require("./_json/draft2019"), {
    recursiveRef: {
      "$recursiveRef with no $recursiveAnchor in the initial target schema resource": [
        "leaf node matches: recursion uses the inner schema",
        "leaf node does not match: recursion uses the inner schema",
      ],
    },
    ref: {
      "refs with relative uris and defs": [
        "invalid on inner field",
        "invalid on outer field",
        "valid on both fields",
      ],
      "relative refs with absolute uris and defs": [
        "invalid on inner field",
        "invalid on outer field",
        "valid on both fields",
      ],
    },
    unevaluatedProperties: {
      "unevaluatedProperties with if/then/else, then not defined": [
        "when if is false and has unevaluated properties",
      ],
    },
  }),
  remotes: getRemotes("draft2019-09"),
  skip: SKIP_DRAFT7,
})

runTest({
  instances: getAjvInstances(_Ajv2020, options, {
    strict: false,
    formats: toHash(SKIP_FORMATS),
  }),
  draft: 2020,
  tests: skipTestCases(require("./_json/draft2020"), {
    dynamicRef: {
      "A $dynamicRef to a $dynamicAnchor in the same schema resource should behave like a normal $ref to an $anchor":
        ["An array of strings is valid"],
      "A $dynamicRef to an $anchor in the same schema resource should behave like a normal $ref to an $anchor":
        ["An array of strings is valid"],
      "A $dynamicRef should resolve to the first $dynamicAnchor still in scope that is encountered when the schema is evaluated":
        ["An array of strings is valid"],
      "A $dynamicRef with intermediate scopes that don't include a matching $dynamicAnchor should not affect dynamic scope resolution":
        ["An array of strings is valid"],
      "An $anchor with the same name as a $dynamicAnchor should not be used for dynamic scope resolution":
        ["Any array is valid"],
      "A $dynamicRef without a matching $dynamicAnchor in the same schema resource should behave like a normal $ref to $anchor":
        ["Any array is valid"],
      "A $dynamicRef with a non-matching $dynamicAnchor in the same schema resource should behave like a normal $ref to $anchor":
        ["Any array is valid"],
      "A $dynamicRef that initially resolves to a schema with a matching $dynamicAnchor should resolve to the first $dynamicAnchor in the dynamic scope":
        [
          "The recursive part is valid against the root",
          "The recursive part is not valid against the root",
        ],
      "A $dynamicRef that initially resolves to a schema without a matching $dynamicAnchor should behave like a normal $ref to $anchor":
        ["The recursive part doesn't need to validate against the root"],
      "after leaving a dynamic scope, it should not be used by a $dynamicRef": [
        "string matches /$defs/thingy, but the $dynamicRef does not stop here",
        "first_scope is not in dynamic scope for the $dynamicRef",
        "/then/$defs/thingy is the final stop for the $dynamicRef",
      ],
      "strict-tree schema, guards against misspelled properties": [
        "instance with misspelled field",
        "instance with correct field",
      ],
      "tests for implementation dynamic anchor and reference link": [
        "incorrect parent schema",
        "incorrect extended schema",
        "correct extended schema",
      ],
      // duplicate
      "Tests for implementation dynamic anchor and reference link. Reference should be independent of any possible ordering.":
        ["incorrect parent schema", "incorrect extended schema", "correct extended schema"],
    },
    ref: {
      "refs with relative uris and defs": [
        "invalid on inner field",
        "invalid on outer field",
        "valid on both fields",
      ],
      "relative refs with absolute uris and defs": [
        "invalid on inner field",
        "invalid on outer field",
        "valid on both fields",
      ],
    },
    unevaluatedItems: {
      "unevaluatedItems depends on adjacent contains": [
        "contains passes, second item is not evaluated",
      ],
      "unevaluatedItems depends on multiple nested contains": [
        "7 not evaluated, fails unevaluatedItems",
      ],
      "unevaluatedItems and contains interact to control item dependency relationship": [
        "only b's are invalid",
        "only c's are invalid",
        "only b's and c's are invalid",
        "only a's and c's are invalid",
      ],
    },
    unevaluatedProperties: {
      "unevaluatedProperties with if/then/else, then not defined": [
        "when if is false and has unevaluated properties",
      ],
    },
  }),
  remotes: getRemotes("draft2020-12"),
  skip: [...SKIP_DRAFT7, "optional/format-assertion"],
})

interface TestSuite {
  name: string
  test: any[]
}

interface SchemaTest {
  instances: Ajv[]
  draft: number
  tests: TestSuite[]
  skip?: string[]
  remotes?: Record<string, any>
}

function runTest({instances, draft, tests, skip = [], remotes = {}}: SchemaTest) {
  for (const ajv of instances) {
    ajv.opts.code.source = true
    if (draft === 6) {
      ajv.addMetaSchema(draft6MetaSchema)
      ajv.opts.defaultMeta = "http://json-schema.org/draft-06/schema#"
    }
    for (const id in remotes) {
      try {
        ajv.addSchema(remotes[id], id)
      } catch (e) {
        console.log(`REMOTE NOT ADDED draft-${draft} ${id}: ${(e as Error).message}`)
      }
    }
    ajvFormats(ajv)
  }

  jsonSchemaTest(withStandalone(instances), {
    description: `JSON-Schema Test Suite draft-${draft}: ${instances.length} ajv instances with different options`,
    suites: {tests},
    only: [],
    skip,
    assert: chai.assert,
    afterError,
    afterEach,
    cwd: __dirname,
    hideFolder: `draft${draft}/`,
    timeout: 30000,
  })
}

interface SkippedTestCases {
  [suite: string]: {
    [test: string]: string[] | true
  }
}

function skipTestCases(suites: TestSuite[], skipCases: SkippedTestCases): TestSuite[] {
  for (const suiteName in skipCases) {
    const suite = suites.find(({name}) => name === suiteName)
    if (!suite) throw new Error(`test suite ${suiteName} not found`)
    for (const testName in skipCases[suiteName]) {
      const test = suite.test.find(({description}) => description === testName)
      if (!test) {
        console.log(`STALE SKIP ${suiteName}: ${testName}`)
        continue
      }
      const skippedCases = skipCases[suiteName][testName]
      suite.test.forEach((t) => {
        if (t.description === testName) {
          if (skippedCases === true) {
            t.skip = true
          } else {
            t.tests.forEach((testCase: any) => {
              if (skippedCases.includes(testCase.description)) {
                testCase.skip = true
              }
            })
          }
        }
      })
    }
  }
  return suites
}
