"use strict"

const fs = require("fs")
const {execFileSync} = require("child_process")

const base = "e504feba51ce49228bc5ff6ac3e6eed8441a3b30"
const git = (...args) => execFileSync("git", args, {encoding: "utf8"})

const changed = {}
for (const file of git("diff", "--name-only", base, "HEAD", "--", "lib").split("\n").filter(Boolean)) {
  const lines = new Set()
  for (const m of git("diff", "-U0", base, "HEAD", "--", file).matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)) {
    const start = Number(m[1])
    const count = m[2] === undefined ? 1 : Number(m[2])
    for (let i = start; i < start + count; i++) lines.add(i)
  }
  changed[file] = lines
}

const records = fs.readFileSync("coverage/lcov.info", "utf8").split("end_of_record")
console.log(`changed files: ${Object.keys(changed).join(", ")}; lcov records: ${records.length}`)
for (const record of records) {
  const source = /^SF:(.*)$/m.exec(record)
  if (source && /util\.(ts|js)$/.test(source[1])) console.log(`record ${source[1]}`)
  const file = source && Object.keys(changed).find((f) => source[1].endsWith(f))
  if (!file) continue
  const lines = changed[file]
  const uncovered = []
  for (const [, line, hits] of record.matchAll(/^DA:(\d+),(\d+)/gm)) {
    if (hits === "0" && lines.has(Number(line))) uncovered.push(`line ${line}`)
  }
  for (const [, line, block, branch, taken] of record.matchAll(/^BRDA:(\d+),(\d+),(\d+),(\d+|-)/gm)) {
    if ((taken === "0" || taken === "-") && lines.has(Number(line))) {
      uncovered.push(`branch ${branch} of block ${block} at line ${line}`)
    }
  }
  console.log(`${file}: changed lines ${[...lines].join(", ")}; uncovered: ${uncovered.join("; ") || "none"}`)
}
