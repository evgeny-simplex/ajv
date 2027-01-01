"use strict"

const fs = require("fs")
const path = require("path")
const {execFileSync, spawnSync} = require("child_process")

const base = process.env.BASE_COMMIT
const baseDir = path.resolve("../base")
const git = (...args) => execFileSync("git", args, {encoding: "utf8"})

const changed = {}
for (const file of git("diff", "--name-only", base, "HEAD", "--", "lib").split("\n").filter(Boolean)) {
  const dist = file.replace(/^lib\//, "dist/").replace(/\.ts$/, ".js")
  const diff = spawnSync("diff", ["-U0", path.join(baseDir, dist), dist], {encoding: "utf8"}).stdout
  const lines = new Set()
  for (const m of diff.matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)) {
    const start = Number(m[1])
    const count = m[2] === undefined ? 1 : Number(m[2])
    for (let i = start; i < start + count; i++) lines.add(i)
  }
  changed[dist] = lines
}

const reported = new Set()
let uncoveredCount = 0
for (const record of fs.readFileSync("coverage/lcov.info", "utf8").split("end_of_record")) {
  const source = /^SF:(.*)$/m.exec(record)
  const file = source && Object.keys(changed).find((f) => source[1].endsWith(f))
  if (!file) continue
  reported.add(file)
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
  uncoveredCount += uncovered.length
  console.log(`${file}: changed lines ${[...lines].join(", ")}; uncovered: ${uncovered.join("; ") || "none"}`)
}
const missing = Object.keys(changed).filter((f) => !reported.has(f))
if (missing.length > 0) console.log(`no coverage records for: ${missing.join(", ")}`)
console.log(`${uncoveredCount} uncovered lines and branches in changed lines`)
