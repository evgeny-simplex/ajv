"use strict"
const path = require("path")
const cases = require("./jtd-focus-cases.cjs")

const [dir, index, calls] = process.argv.slice(2)
const Ajv = require(path.resolve(dir, "dist/jtd"))
const {schema, data} = cases[Number(index)]
const validate = new Ajv().compile(schema)
const N = Number(calls)
const BATCHES = 5

function nsPerCall() {
  let valid = 0
  const start = process.hrtime.bigint()
  for (let i = 0; i < N; i++) if (validate(data)) valid++
  const ns = Number(process.hrtime.bigint() - start) / N
  if (valid !== N) throw new Error("data must be valid")
  return ns
}

nsPerCall()
const samples = []
for (let b = 0; b < BATCHES; b++) samples.push(nsPerCall())
console.log(Math.min(...samples))
