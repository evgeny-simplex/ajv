"use strict"
const fs = require("fs")
const path = require("path")
const {execFileSync} = require("child_process")
const cases = require("./jtd-focus-cases.cjs")

const [masterDir, master2Dir, fixDir, outDir] = process.argv.slice(2)
const builds = [masterDir, master2Dir, fixDir]
const LEVELS = [
  {rounds: 31, calls: 5000000},
  {rounds: 63, calls: 10000000},
  {rounds: 127, calls: 10000000},
]
const START = Date.now()
const DEADLINE = START + 30 * 60 * 1000
const RESAMPLES = 10000
const LIMIT = 0.03
const measure = path.join(__dirname, "jtd-focus-measure.cjs")

function elapsed() {
  return `${Math.round((Date.now() - START) / 1000)}s`
}

function nsPerCall(dir, index, calls) {
  const out = execFileSync(process.execPath, [measure, dir, String(index), String(calls)])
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

function bootstrapCI(xs) {
  const random = prng(1)
  const medians = []
  for (let i = 0; i < RESAMPLES; i++) {
    medians.push(median(xs.map(() => xs[Math.floor(random() * xs.length)])))
  }
  medians.sort((a, b) => a - b)
  return [medians[Math.floor(RESAMPLES * 0.025)], medians[Math.ceil(RESAMPLES * 0.975) - 1]]
}

function measureRow(c, {rounds, calls}) {
  const ns = builds.map(() => [])
  for (let r = 0; r <= rounds; r++) {
    if (Date.now() > DEADLINE) return undefined
    for (let k = 0; k < builds.length; k++) {
      const b = (k + r) % builds.length
      const x = nsPerCall(builds[b], c, calls)
      if (r > 0) ns[b].push(x)
    }
    if (r % 10 === 0) console.log(`  ${cases[c].name}: round ${r}/${rounds} ${elapsed()}`)
  }
  return ns
}

function summary(name, level, ns) {
  const [master, master2, fix] = ns
  const aa = master2.map((x, i) => x / master[i])
  const fx = fix.map((x, i) => x / master[i])
  const aaCI = bootstrapCI(aa)
  return {
    name,
    ...LEVELS[level],
    valid: aaCI[0] >= 1 - LIMIT && aaCI[1] <= 1 + LIMIT,
    masterNs: median(master),
    addedNs: median(fix.map((x, i) => x - master[i])),
    aa: {median: median(aa), ci: aaCI},
    fix: {median: median(fx), ci: bootstrapCI(fx)},
    samples: {master, master2, fix},
  }
}

const results = cases.map(({name}) => ({name, valid: false}))
for (let level = 0; level < LEVELS.length; level++) {
  for (let c = 0; c < cases.length; c++) {
    if (results[c].valid) continue
    const {rounds, calls} = LEVELS[level]
    console.log(`${cases[c].name}: ${rounds} rounds x ${calls} calls ${elapsed()}`)
    const ns = measureRow(c, LEVELS[level])
    if (!ns) {
      console.log(`  deadline reached ${elapsed()}`)
      continue
    }
    results[c] = summary(cases[c].name, level, ns)
    const {aa, fix, valid} = results[c]
    console.log(
      `  A/A ${aa.median.toFixed(3)} [${aa.ci.map((x) => x.toFixed(3)).join(", ")}]` +
        ` fix ${fix.median.toFixed(3)} [${fix.ci.map((x) => x.toFixed(3)).join(", ")}]` +
        ` ${valid ? "valid" : "invalid"} ${elapsed()}`
    )
  }
}

fs.mkdirSync(outDir, {recursive: true})
fs.writeFileSync(path.join(outDir, "bench.json"), JSON.stringify(results, null, 2))

const ci = ({median: m, ci: [lo, hi]}) => `${m.toFixed(3)} [${lo.toFixed(3)}, ${hi.toFixed(3)}]`
console.log(
  `\nMedian over rounds of the per-round time ratio, 95% bootstrap CI (${RESAMPLES} resamples).`
)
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
