"use strict"

function Scope() {}
Scope.prototype = Object.create(null)

const candidates = {
  "Object.create(null)": () => Object.create(null),
  "{}": () => ({}),
  "{__proto__: null}": () => ({__proto__: null}),
  "Object.setPrototypeOf({}, null)": () => Object.setPrototypeOf({}, null),
  "new Scope() with a null-prototype prototype": () => new Scope(),
}

const fast = new Function("o", "return %HasFastProperties(o)")

for (const [name, create] of Object.entries(candidates)) {
  const empty = create()
  const one = create()
  one.node = function validate() {}
  const copied = create()
  for (const key of ["a", "b", "c"]) copied[key] = key
  copied.node = one.node
  console.log(`${name}: fast empty ${fast(empty)}, one anchor ${fast(one)}, four keys ${fast(copied)}`)
}

const readsBody = `
  const scope = create()
  scope.node = function validate() {}
  const has = Object.prototype.hasOwnProperty
  let sink = 0
  const n = 2e7
  const start = process.hrtime.bigint()
  for (let i = 0; i < n; i++) if (has.call(scope, "node") && scope.node) sink++
  return {ns: Number(process.hrtime.bigint() - start) / n, sink}
`

for (const [name, create] of Object.entries(candidates)) {
  const reads = new Function("create", "process", readsBody)
  for (let round = 0; round < 3; round++) {
    console.log(`${name} round ${round}: ${reads(create, process).ns.toFixed(2)} ns per lookup`)
  }
}
