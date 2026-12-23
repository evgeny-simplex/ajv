"use strict"

const fs = require("fs")

const {tests} = JSON.parse(fs.readFileSync(process.argv[2], "utf8"))
let passed = 0
for (const test of tests) {
  const failed = test.err && Object.keys(test.err).length > 0
  if (!failed) passed++
  const result = failed ? `fails: ${String(test.err.message).split("\n")[0]}` : "passes"
  console.log(`${test.fullTitle}: ${result}`)
}
console.log(`${tests.length - passed} of ${tests.length} new tests fail on master`)
if (tests.length === 0 || passed > 0) process.exit(1)
