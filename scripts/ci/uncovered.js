"use strict"

const fs = require("fs")
const path = require("path")

const coverage = JSON.parse(fs.readFileSync(process.argv[2], "utf8"))
let total = 0
let missed = 0
const rows = []
for (const [file, data] of Object.entries(coverage)) {
  const rel = path.relative(process.cwd(), file)
  for (const [id, counts] of Object.entries(data.b)) {
    const branch = data.branchMap[id]
    counts.forEach((count, i) => {
      total++
      if (count > 0) return
      missed++
      const loc = branch.locations[i] && branch.locations[i].start.line ? branch.locations[i] : branch.loc
      rows.push(`${rel}:${loc.start.line} ${branch.type} arm ${i}`)
    })
  }
}
console.log(`arms: ${total}, not run: ${missed}`)
for (const row of rows.sort()) console.log(`UNCOVERED ${row}`)
