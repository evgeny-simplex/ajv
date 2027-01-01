"use strict"

const fs = require("fs")

const [baseLcov, headLcov] = process.argv.slice(2)

function uncovered(file) {
  const result = {}
  for (const record of fs.readFileSync(file, "utf8").split("end_of_record")) {
    const source = /^SF:.*?(dist\/.*)$/m.exec(record)
    if (!source) continue
    const lines = []
    for (const [, line, block, branch, taken] of record.matchAll(/^BRDA:(\d+),(\d+),(\d+),(\d+|-)/gm)) {
      if (taken === "0" || taken === "-") lines.push(`branch ${branch} of block ${block} at line ${line}`)
    }
    for (const [, line, hits] of record.matchAll(/^DA:(\d+),(\d+)/gm)) {
      if (hits === "0") lines.push(`line ${line}`)
    }
    result[source[1]] = lines
  }
  return result
}

const base = uncovered(baseLcov)
const head = uncovered(headLcov)
let worse = 0
for (const file of Object.keys(head).sort()) {
  const before = (base[file] || []).length
  const after = head[file].length
  if (after !== before) console.log(`${file}: ${before} uncovered on base, ${after} on head`)
  if (after > before) {
    worse++
    console.log(`  head: ${head[file].join("; ")}`)
    console.log(`  base: ${(base[file] || []).join("; ")}`)
  }
}
console.log(`${worse} files with more uncovered lines or branches on head`)
