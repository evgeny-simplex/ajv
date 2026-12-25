"use strict"
const fs = require("fs")
const path = require("path")

const dir = process.argv[2]
const results = fs
  .readdirSync(dir)
  .filter((f) => /^bench-\d+\.json$/.test(f))
  .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))
  .sort((a, b) => a.row - b.row)

const show = ({median: m, ci: [lo, hi]}, d) => `${m.toFixed(d)} [${lo.toFixed(d)}, ${hi.toFixed(d)}]`
console.log("Medians over rounds of per-round values, 95% bootstrap CI (10000 resamples).")
console.log(
  "| Schema | code | rounds x calls | master ns | added ns | A/A ns | A/A ratio | fix/master | valid by |"
)
console.log("|---|---|---|---|---|---|---|---|---|")
for (const r of results) {
  if (!r.valid) {
    console.log(`| ${r.name} | ${r.code} | not measured | | | | | | |`)
    continue
  }
  console.log(
    `| ${r.name} | ${r.code} | ${r.rounds} x ${r.calls} | ${r.masterNs.toFixed(2)}` +
      ` | ${show(r.addedNs, 2)} | ${show(r.aaNs, 2)} | ${show(r.aa, 3)} | ${show(r.fix, 3)}` +
      ` | ${r.validBy} |`
  )
}
