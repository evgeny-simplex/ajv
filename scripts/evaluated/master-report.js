"use strict"

const fs = require("fs")

const {tests} = JSON.parse(fs.readFileSync(process.argv[2], "utf8"))
let failed = 0
for (const test of tests) {
  const error = test.err && Object.keys(test.err).length > 0 ? test.err : undefined
  if (error) failed++
  const result = error ? `fails: ${String(error.message).split("\n")[0]}` : "passes"
  console.log(`${test.fullTitle}: ${result}`)
}
console.log(`${failed} of ${tests.length} new tests fail on ${process.argv[3]}`)
if (tests.length === 0) process.exit(1)
