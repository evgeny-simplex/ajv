"use strict"

const fs = require("fs")

const report = JSON.parse(fs.readFileSync(process.argv[2], "utf8"))
const counts = {}

function add(kind, test) {
  const m = /^(JSON-Schema Test Suite draft-2020[^:]*): .*? options tests (\S+) /.exec(test.fullTitle)
  if (!m || m[2].startsWith("optional/")) return
  const run = m[1]
  counts[run] = counts[run] || {passed: 0, skipped: 0, failed: 0, skippedCases: [], failedCases: []}
  counts[run][kind]++
  if (kind === "skipped") counts[run].skippedCases.push(test.fullTitle.slice(m[0].length - m[2].length - 1))
  if (kind === "failed") counts[run].failedCases.push(test.fullTitle.slice(m[0].length - m[2].length - 1))
}

for (const t of report.passes) add("passed", t)
for (const t of report.pending) add("skipped", t)
for (const t of report.failures) add("failed", t)

for (const [run, c] of Object.entries(counts)) {
  console.log(`${run}: ${c.passed} passed, ${c.skipped} skipped, ${c.failed} failed (required cases)`)
  for (const s of c.skippedCases) console.log(`  skipped: ${s}`)
  for (const f of c.failedCases) console.log(`  failed: ${f}`)
}
