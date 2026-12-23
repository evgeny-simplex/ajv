"use strict"

const path = require("path")
const fs = require("fs")
const {spawnSync} = require("child_process")

const rounds = Number(process.argv[2] || 7)
const builds = process.env.BUILDS || path.resolve(__dirname, "../../../builds")
const measureScript = path.join(__dirname, "measure.js")
const dirs = {master: "m", jason: "j", head: "h"}

const configs = (process.env.BENCH_CONFIGS || "master off,jason off,jason on,head off,head on")
  .split(",")
  .map((config) => {
    const [build, mode] = config.trim().split(" ")
    return {build, mode}
  })
const configName = ({build, mode}) => `${build} ${mode}`

const validated = [
  "object",
  "refs",
  "tree3",
  "tree364",
  "openapi",
  "schemaBase",
  "openapiLarge",
  "schemaBaseLarge",
  "generic",
  "itemResource",
  "meta",
]
const compiled = ["object", "refs", "tree3", "openapi", "schemaBase", "generic", "itemResource"]
const tasks = [
  ...validated.map((w) => [w, "validate"]),
  ...compiled.map((w) => [w, "compile"]),
  ...compiled.map((w) => [w, "compileNoValidate"]),
  ["meta", "metaCompile"],
]

const defaultComparisons =
  "head on/jason on,jason on/master off,head on/master off,jason off/master off,head off/master off"
const comparisons = (process.env.BENCH_COMPARISONS || defaultComparisons)
  .split(",")
  .map((pair) => pair.split("/").map((name) => name.trim()))

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle(items, rand) {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function run(config, workload, kind) {
  const dir = dirs[config.build] || config.build
  const args = [measureScript, path.join(builds, dir), workload, kind, config.mode]
  const out = spawnSync(process.execPath, args, {encoding: "utf8", maxBuffer: 1 << 24})
  try {
    return JSON.parse(out.stdout)
  } catch (e) {
    return {error: `${out.status} ${(out.stderr || out.stdout || "").slice(0, 300)}`}
  }
}

const results = {}
const rand = random(20261223)
for (let round = 0; round < rounds; round++) {
  for (const [workload, kind] of tasks) {
    const key = `${workload} ${kind}`
    const byConfig = (results[key] = results[key] || {})
    for (const config of shuffle(configs, rand)) {
      const name = configName(config)
      ;(byConfig[name] = byConfig[name] || []).push(run(config, workload, kind))
    }
  }
  process.stderr.write(`round ${round + 1}/${rounds}\n`)
}

fs.writeFileSync("bench.json", JSON.stringify({rounds, results}, null, 2))

function formatValue(value, unit) {
  if (unit === "ms") return value >= 10 ? value.toFixed(1) : value.toPrecision(3)
  if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}k`
  return value.toFixed(1)
}

function cell(runs) {
  const error = runs.find((r) => r.error)
  if (error) return `error: ${error.error.replace(/\|/g, "/").slice(0, 80)}`
  const values = runs.map((r) => r.value)
  const {unit} = runs[0]
  const range = `${formatValue(Math.min(...values), unit)}–${formatValue(Math.max(...values), unit)}`
  const wrong = runs.some((r) => r.correct === false) ? " wrong result" : ""
  return `${formatValue(median(values), unit)} (${range})${wrong}`
}

function speedups(a, b) {
  return a.map((r, i) => (r.unit === "ms" ? b[i].value / r.value : r.value / b[i].value))
}

function comparison(a, b) {
  if (!a || !b || a.some((r) => r.error) || b.some((r) => r.error)) return "n/a"
  if (a.some((r) => r.correct === false) || b.some((r) => r.correct === false)) return "wrong result"
  const ratios = speedups(a, b)
  const low = Math.min(...ratios)
  const high = Math.max(...ratios)
  const text = `${median(ratios).toFixed(2)} (${low.toFixed(2)}–${high.toFixed(2)})`
  return low > 1 || high < 1 ? `**${text}**` : text
}

const lines = [
  `Rounds: ${rounds}. Values: median (min–max) over rounds.`,
  "Ratios: speed of the first configuration over the second, per round: median (min–max);",
  "above 1 means faster; bold when the range excludes 1.",
  "",
]
for (const kind of ["validate", "compile", "compileNoValidate", "metaCompile"]) {
  const unit = kind === "validate" ? "validations/s" : "ms"
  lines.push(`### ${kind} (${unit})`, "")
  const header = ["workload", ...configs.map(configName), ...comparisons.map(([a, b]) => `${a} / ${b}`)]
  lines.push(`| ${header.join(" | ")} |`, `|${header.map(() => "---").join("|")}|`)
  for (const [workload, k] of tasks) {
    if (k !== kind) continue
    const byConfig = results[`${workload} ${kind}`]
    const row = [
      workload,
      ...configs.map((c) => cell(byConfig[configName(c)])),
      ...comparisons.map(([a, b]) => comparison(byConfig[a], byConfig[b])),
    ]
    lines.push(`| ${row.join(" | ")} |`)
  }
  lines.push("")
}
process.stdout.write(lines.join("\n"))
