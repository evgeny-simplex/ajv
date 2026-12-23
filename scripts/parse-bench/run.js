"use strict"

const path = require("path")
const {execFileSync} = require("child_process")
const workloads = require("./workloads")

const builds = process.env.BUILDS || path.resolve(__dirname, "../../../builds")
const rounds = +(process.argv[2] || 11)
const names = ["a1", "a2", "pr", "once"]

const results = {}
for (const w in workloads) results[w] = Object.fromEntries(names.map((b) => [b, []]))

for (let r = 0; r < rounds; r++) {
  const order = names.map((_, i) => names[(i + r) % names.length])
  for (const w in workloads) {
    for (const b of order) {
      const out = execFileSync("node", [path.join(__dirname, "measure.js"), path.join(builds, b), w])
      results[w][b].push(JSON.parse(out.toString()).ns)
    }
  }
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

console.log(`${rounds} rounds, one fresh process per measurement, build order rotated each round`)
console.log("ns per parse: median (min-max) of round medians; ratio: median / median of a1\n")
for (const w in workloads) {
  console.log(w)
  const base = median(results[w].a1)
  for (const b of names) {
    const xs = results[w][b]
    const m = median(xs)
    const line = `${m.toFixed(1)} (${Math.min(...xs).toFixed(1)}-${Math.max(...xs).toFixed(1)})`
    console.log(`  ${b.padEnd(5)} ${line.padEnd(24)} ratio ${(m / base).toFixed(3)}`)
  }
}
