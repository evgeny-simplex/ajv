"use strict"

const path = require("path")
const fs = require("fs")
const {spawnSync} = require("child_process")
const workloads = require("./workloads")

const rounds = Number(process.argv[2] || 7)
const builds = path.resolve(__dirname, "../../../builds")
const measureScript = path.join(__dirname, "measure.js")

const order = ["base", "base2", "head"]
const configs = fs.readdirSync(builds).sort((a, b) => order.indexOf(a) - order.indexOf(b))
const comparisons = configs.slice(1).map((name) => [name, "base"])

const selected = (process.env.WORKLOADS || "").split(" ").filter(Boolean)
const names = Object.keys(workloads.ajv).filter((n) => !selected.length || selected.includes(n))
const compiled = selected.length ? [] : names.filter((name) => !workloads.ajv[name].meta)
const kinds = [
  {kind: "validate", title: "Validation (validations/s)", workloads: names},
  {kind: "compile", title: "Compilation of the schema (ms)", workloads: compiled},
  {kind: "meta", title: "Compilation of the 2020-12 meta-schema (ms)", workloads: selected.length ? [] : ["meta"]},
].filter((k) => k.workloads.length)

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
  const args = [measureScript, path.join(builds, config), workload, kind]
  const out = spawnSync(process.execPath, args, {encoding: "utf8"})
  try {
    return JSON.parse(out.stdout)
  } catch (e) {
    return {error: `${out.status} ${(out.stderr || out.stdout || "").slice(0, 300)}`}
  }
}

const results = {}
const rand = random(20261223)
for (let round = 0; round < rounds; round++) {
  for (const {kind, workloads: ws} of kinds) {
    for (const workload of ws) {
      const key = `${workload} ${kind}`
      const byConfig = (results[key] = results[key] || {})
      for (const config of shuffle(configs, rand)) {
        ;(byConfig[config] = byConfig[config] || []).push(run(config, workload, kind))
      }
    }
  }
  process.stderr.write(`round ${round + 1}/${rounds}\n`)
}

fs.writeFileSync("bench.json", JSON.stringify({rounds, results}, null, 2))

function format(value, unit) {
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
  const wrong = runs.some((r) => !r.correct) ? " wrong result" : ""
  const range = `${format(Math.min(...values), unit)}–${format(Math.max(...values), unit)}`
  return `${format(median(values), unit)} (${range})${wrong}`
}

function comparison(a, b) {
  if (!a || !b || a.some((r) => r.error) || b.some((r) => r.error)) return "n/a"
  const ratios = a.map((r, i) => (r.unit === "ms" ? b[i].value / r.value : r.value / b[i].value))
  const low = Math.min(...ratios)
  const high = Math.max(...ratios)
  const text = `${median(ratios).toFixed(3)} (${low.toFixed(3)}–${high.toFixed(3)})`
  return low > 1 || high < 1 ? `**${text}**` : text
}

const lines = [
  `Rounds: ${rounds}; each measurement in a fresh process, builds shuffled in each round.`,
  "Values: median (min–max) over rounds. Ratios: speed of the first build over the second (for times,",
  "the inverse ratio of times), per round: median (min–max); above 1 is faster; bold when the range excludes 1.",
  "",
]
for (const {kind, title, workloads: ws} of kinds) {
  lines.push(`### ${title}`, "")
  const header = ["workload", ...configs, ...comparisons.map(([a, b]) => `${a} / ${b}`)]
  lines.push(`| ${header.join(" | ")} |`, `|${header.map(() => "---").join("|")}|`)
  for (const workload of ws) {
    const byConfig = results[`${workload} ${kind}`]
    const row = [
      workload,
      ...configs.map((c) => cell(byConfig[c])),
      ...comparisons.map(([a, b]) => comparison(byConfig[a], byConfig[b])),
    ]
    lines.push(`| ${row.join(" | ")} |`)
  }
  lines.push("")
}
process.stdout.write(lines.join("\n"))
