"use strict"
const fs = require("fs")
const path = require("path")

const dir = process.argv[2]
const results = fs
  .readdirSync(dir)
  .filter((f) => /^bench-\d+\.json$/.test(f))
  .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))
  .sort((a, b) => a.row - b.row)

const ci = ({median: m, ci: [lo, hi]}) => `${m.toFixed(3)} [${lo.toFixed(3)}, ${hi.toFixed(3)}]`
console.log("Median over rounds of the per-round time ratio, 95% bootstrap CI (10000 resamples).")
console.log("| Schema | rounds x calls | master ns | added ns | A/A | fix/master |")
console.log("|---|---|---|---|---|---|")
for (const r of results) {
  if (!r.valid) {
    console.log(`| ${r.name} | not measured | | | | |`)
    continue
  }
  console.log(
    `| ${r.name} | ${r.rounds} x ${r.calls} | ${r.masterNs.toFixed(2)} | ${r.addedNs.toFixed(2)}` +
      ` | ${ci(r.aa)} | ${ci(r.fix)} |`
  )
}
