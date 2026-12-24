"use strict"
const path = require("path")
const {execFileSync} = require("child_process")
const cases = require("./jtd-focus-cases.cjs")

const builds = [process.argv[2], process.argv[3], process.argv[4]]
const ROUNDS = 31
const CALLS = 5000000
const measure = path.join(__dirname, "jtd-focus-measure.cjs")

function nsPerCall(dir, index) {
  const out = execFileSync(process.execPath, [measure, dir, String(index), String(CALLS)])
  return Number(out.toString())
}

const samples = cases.map(() => builds.map(() => []))
const start = Date.now()
for (let r = 0; r <= ROUNDS; r++) {
  for (let c = 0; c < cases.length; c++) {
    for (let k = 0; k < builds.length; k++) {
      const b = (k + r) % builds.length
      const ns = nsPerCall(builds[b], c)
      if (r > 0) samples[c][b].push(ns)
    }
  }
  console.log(`round ${r}/${ROUNDS}${r ? "" : " (warm-up)"} ${Math.round((Date.now() - start) / 1000)}s`)
}

function median(xs) {
  return [...xs].sort((a, b) => a - b)[xs.length >> 1]
}

function stats(xs, digits) {
  const [lo, hi] = [Math.min(...xs), Math.max(...xs)].map((x) => x.toFixed(digits))
  return `${median(xs).toFixed(digits)} (${lo}–${hi})`
}

console.log(
  `\n${ROUNDS} rounds, ${CALLS} calls per batch, minimum of 5 batches per process, ratios paired by round`
)
console.log("| Schema | master ns | fix ns | A/A time ratio | fix time ratio |")
console.log("|---|---|---|---|---|")
for (const [c, {name}] of cases.entries()) {
  const [master, master2, fix] = samples[c]
  const aa = master2.map((x, i) => x / master[i])
  const fx = fix.map((x, i) => x / master[i])
  console.log(
    `| ${name} | ${stats(master, 2)} | ${stats(fix, 2)} | ${stats(aa, 3)} | ${stats(fx, 3)} |`
  )
}
