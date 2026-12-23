"use strict"

const path = require("path")
const workloads = require("./workloads")

const [dir, name] = process.argv.slice(2)
const AjvJTD = require(path.join(dir, "dist", "jtd"))
const {schema, data} = workloads[name]
const parse = new AjvJTD().compileParser(schema)
const json = JSON.stringify(data)
let sink = 0

function run(n) {
  for (let i = 0; i < n; i++) {
    const res = parse(json)
    sink += res === undefined ? 1 : 0
  }
}

const warmupEnd = process.hrtime.bigint() + 300000000n
let calibrated = 0
while (process.hrtime.bigint() < warmupEnd) {
  run(100)
  calibrated += 100
}
const batch = Math.max(100, Math.floor(calibrated / 6))
const samples = []
for (let s = 0; s < 15; s++) {
  const start = process.hrtime.bigint()
  run(batch)
  samples.push(Number(process.hrtime.bigint() - start) / batch)
}
samples.sort((a, b) => a - b)
if (sink !== 0) throw new Error("parse failed")
console.log(JSON.stringify({ns: samples[7]}))
