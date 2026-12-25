"use strict"
const fs = require("fs")
const path = require("path")
const {execFileSync} = require("child_process")
const cases = require("./jtd-focus-cases.cjs")

const [masterDir, master2Dir, fixDir, outDir, rowArg] = process.argv.slice(2)
const builds = [masterDir, master2Dir, fixDir]
const row = Number(rowArg)
const LEVELS = [
  {rounds: 31, calls: 5000000},
  {rounds: 63, calls: 10000000},
  {rounds: 127, calls: 10000000},
]
const START = Date.now()
const DEADLINE = START + 18 * 60 * 1000
const RESAMPLES = 10000
const LIMIT = 0.03
const NS_LIMIT = 0.1
const measure = path.join(__dirname, "jtd-focus-measure.cjs")

function elapsed() {
  return `${Math.round((Date.now() - START) / 1000)}s`
}

function nsPerCall(dir, index, calls) {
  const out = execFileSync(process.execPath, [measure, dir, String(index), String(calls)])
  return Number(out.toString())
}

const standalone = path.join(__dirname, "jtd-focus-standalone.cjs")

function moduleCode(dir) {
  const file = path.resolve(dir, "standalone", `${row}.js`)
  execFileSync(process.execPath, [standalone, dir, String(row), file])
  const dist = JSON.stringify(path.resolve(dir, "dist") + "/")
  return fs.readFileSync(file, "utf8").split(dist).join("")
}

const [masterCode, master2Code, fixCode] = builds.map(moduleCode)
if (masterCode !== master2Code) throw new Error("master builds generate different code")
const code = masterCode === fixCode ? "same" : "changed"
console.log(`generated code: ${code}`)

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
  const aaNs = master2.map((x, i) => x - master[i])
  const fixNs = fix.map((x, i) => x - master[i])
  const aaCI = bootstrapCI(aa)
  const aaNsCI = bootstrapCI(aaNs)
  const byRatio = aaCI[0] >= 1 - LIMIT && aaCI[1] <= 1 + LIMIT
  const byNs = median(master) < 2 && aaNsCI[0] >= -NS_LIMIT && aaNsCI[1] <= NS_LIMIT
  return {
    name,
    ...LEVELS[level],
    valid: byRatio || byNs,
    validBy: byRatio ? "ratio" : byNs ? "ns" : "none",
    masterNs: median(master),
    aa: {median: median(aa), ci: aaCI},
    fix: {median: median(fx), ci: bootstrapCI(fx)},
    aaNs: {median: median(aaNs), ci: aaNsCI},
    addedNs: {median: median(fixNs), ci: bootstrapCI(fixNs)},
    samples: {master, master2, fix},
  }
}

let result = {row, code, name: cases[row].name, valid: false}
for (let level = 0; level < LEVELS.length && !result.valid; level++) {
  const {rounds, calls} = LEVELS[level]
  console.log(`${cases[row].name}: ${rounds} rounds x ${calls} calls ${elapsed()}`)
  const ns = measureRow(row, LEVELS[level])
  if (!ns) {
    console.log(`  deadline reached ${elapsed()}`)
    break
  }
  result = {row, code, ...summary(cases[row].name, level, ns)}
  const {aa, fix, aaNs, addedNs, validBy} = result
  const show = ({median: m, ci}, d) => `${m.toFixed(d)} [${ci.map((x) => x.toFixed(d)).join(", ")}]`
  console.log(
    `  A/A ${show(aa, 3)} fix ${show(fix, 3)} A/A ns ${show(aaNs, 2)}` +
      ` added ns ${show(addedNs, 2)} valid by ${validBy} ${elapsed()}`
  )
}

fs.mkdirSync(outDir, {recursive: true})
fs.writeFileSync(path.join(outDir, `bench-${row}.json`), JSON.stringify(result, null, 2))
