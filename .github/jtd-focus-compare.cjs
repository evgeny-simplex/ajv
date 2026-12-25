"use strict"
const path = require("path")
const {execFileSync} = require("child_process")
const cases = require("./jtd-focus-cases.cjs")

const [masterDir, master2Dir, oldDir, newDir, rowArg] = process.argv.slice(2)
const builds = [masterDir, master2Dir, oldDir, newDir]
const row = Number(rowArg)
const LEVELS = [
  {rounds: 31, calls: 5000000},
  {rounds: 63, calls: 10000000},
  {rounds: 127, calls: 10000000},
]
const START = Date.now()
const DEADLINE = START + 16 * 60 * 1000
const RESAMPLES = 10000
const LIMIT = 0.03
const NS_LIMIT = 0.1
const measure = path.join(__dirname, "jtd-focus-measure.cjs")

function elapsed() {
  return `${Math.round((Date.now() - START) / 1000)}s`
}

function nsPerCall(dir, calls) {
  const out = execFileSync(process.execPath, [measure, dir, String(row), String(calls)])
  return Number(out.toString())
}

function median(xs) {
  const s = [...xs].sort((a, b) => a - b)
  return s[s.length >> 1]
}

function prng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function stat(xs) {
  const random = prng(1)
  const medians = []
  for (let i = 0; i < RESAMPLES; i++) {
    medians.push(median(xs.map(() => xs[Math.floor(random() * xs.length)])))
  }
  medians.sort((a, b) => a - b)
  const ci = [medians[Math.floor(RESAMPLES * 0.025)], medians[Math.ceil(RESAMPLES * 0.975) - 1]]
  return {median: median(xs), ci}
}

function show({median: m, ci}, d) {
  return `${m.toFixed(d)} [${ci.map((x) => x.toFixed(d)).join(", ")}]`
}

function measureRow({rounds, calls}) {
  const ns = builds.map(() => [])
  for (let r = 0; r <= rounds; r++) {
    if (Date.now() > DEADLINE) return undefined
    for (let k = 0; k < builds.length; k++) {
      const b = (k + r) % builds.length
      const x = nsPerCall(builds[b], calls)
      if (r > 0) ns[b].push(x)
    }
    if (r % 10 === 0) console.log(`  round ${r}/${rounds} ${elapsed()}`)
  }
  return ns
}

for (const level of LEVELS) {
  console.log(`${cases[row].name}: ${level.rounds} rounds x ${level.calls} calls ${elapsed()}`)
  const ns = measureRow(level)
  if (!ns) {
    console.log(`  deadline reached, not measured ${elapsed()}`)
    break
  }
  const [master, master2, oldFix, newFix] = ns
  const diff = (xs, ys) => xs.map((x, i) => x - ys[i])
  const ratio = (xs, ys) => xs.map((x, i) => x / ys[i])
  const aa = stat(ratio(master2, master))
  const aaNs = stat(diff(master2, master))
  const valid =
    (aa.ci[0] >= 1 - LIMIT && aa.ci[1] <= 1 + LIMIT) ||
    (aaNs.ci[0] >= -NS_LIMIT && aaNs.ci[1] <= NS_LIMIT)
  console.log(`  ns per call: master ${show(stat(master), 2)}`)
  console.log(`  ns per call: master-2 ${show(stat(master2), 2)}`)
  console.log(`  ns per call: old fix ${show(stat(oldFix), 2)}`)
  console.log(`  ns per call: new fix ${show(stat(newFix), 2)}`)
  console.log(`  A/A ratio ${show(aa, 3)}, A/A ns ${show(aaNs, 2)}`)
  console.log(`  old fix - master ns ${show(stat(diff(oldFix, master)), 2)}`)
  console.log(`  new fix - master ns ${show(stat(diff(newFix, master)), 2)}`)
  console.log(`  new fix - old fix ns ${show(stat(diff(newFix, oldFix)), 2)}`)
  console.log(`  new fix / old fix ${show(stat(ratio(newFix, oldFix)), 3)}`)
  console.log(`  ${valid ? "valid" : "invalid"} ${elapsed()}`)
  if (valid) break
}
