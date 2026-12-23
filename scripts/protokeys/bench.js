"use strict"

const path = require("path")
const fs = require("fs")
const {spawnSync} = require("child_process")
const workloads = require("./workloads")

const rounds = Number(process.argv[2] || 7)
const builds = path.resolve(__dirname, "../../../builds")
const measureScript = path.join(__dirname, "measure.js")

const order = ["master", "head", "create", "equality"]
const buildNames = fs.readdirSync(builds).sort((a, b) => order.indexOf(a) - order.indexOf(b))

const groups = [
  {
    title: "Validation (validations/s)",
    configs: buildNames,
    workloads: Object.keys(workloads.ajv),
    target: (config) => path.join(builds, config),
    comparisons: buildNames.slice(1).map((name) => [name, "master"]),
  },
  {
    title: "Tracker pattern (calls/s)",
    configs: ["micro:literal", "micro:create", "micro:shared", "micro:fast"],
    workloads: ["tracker"],
    target: (config) => config,
    comparisons: [
      ["micro:create", "micro:literal"],
      ["micro:shared", "micro:literal"],
      ["micro:fast", "micro:shared"],
    ],
  },
  {
    title: "uniqueItems index pattern (calls/s)",
    configs: ["micro:literal", "micro:create", "micro:shared", "micro:fast", "micro:map"],
    workloads: ["uniqueStrings", "uniqueNumbers"],
    target: (config) => config,
    comparisons: [
      ["micro:create", "micro:literal"],
      ["micro:shared", "micro:literal"],
      ["micro:fast", "micro:shared"],
      ["micro:map", "micro:shared"],
    ],
  },
]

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

function run(target, workload) {
  const out = spawnSync(process.execPath, [measureScript, target, workload], {encoding: "utf8"})
  try {
    return JSON.parse(out.stdout)
  } catch (e) {
    return {error: `${out.status} ${(out.stderr || out.stdout || "").slice(0, 300)}`}
  }
}

const results = {}
const rand = random(20261223)
for (let round = 0; round < rounds; round++) {
  for (const group of groups) {
    for (const workload of group.workloads) {
      const byConfig = (results[workload] = results[workload] || {})
      for (const config of shuffle(group.configs, rand)) {
        ;(byConfig[config] = byConfig[config] || []).push(run(group.target(config), workload))
      }
    }
  }
  process.stderr.write(`round ${round + 1}/${rounds}\n`)
}

fs.writeFileSync("bench.json", JSON.stringify({rounds, results}, null, 2))

function format(value) {
  if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}k`
  return value.toFixed(1)
}

function cell(runs) {
  const error = runs.find((r) => r.error)
  if (error) return `error: ${error.error.replace(/\|/g, "/").slice(0, 80)}`
  const values = runs.map((r) => r.value)
  const wrong = runs.some((r) => !r.correct) ? " wrong result" : ""
  return `${format(median(values))} (${format(Math.min(...values))}–${format(Math.max(...values))})${wrong}`
}

function comparison(a, b) {
  if (!a || !b || a.some((r) => r.error) || b.some((r) => r.error)) return "n/a"
  const ratios = a.map((r, i) => r.value / b[i].value)
  const low = Math.min(...ratios)
  const high = Math.max(...ratios)
  const text = `${median(ratios).toFixed(3)} (${low.toFixed(3)}–${high.toFixed(3)})`
  return low > 1 || high < 1 ? `**${text}**` : text
}

const lines = [
  `Rounds: ${rounds}; each measurement in a fresh process, configurations shuffled in each round.`,
  "Values: median (min–max) over rounds. Ratios: speed of the first configuration over the second,",
  "per round: median (min–max); above 1 is faster; bold when the range excludes 1.",
  "",
]
for (const group of groups) {
  lines.push(`### ${group.title}`, "")
  const header = ["workload", ...group.configs, ...group.comparisons.map(([a, b]) => `${a} / ${b}`)]
  lines.push(`| ${header.join(" | ")} |`, `|${header.map(() => "---").join("|")}|`)
  for (const workload of group.workloads) {
    const byConfig = results[workload]
    const row = [
      workload,
      ...group.configs.map((c) => cell(byConfig[c])),
      ...group.comparisons.map(([a, b]) => comparison(byConfig[a], byConfig[b])),
    ]
    lines.push(`| ${row.join(" | ")} |`)
  }
  lines.push("")
}
process.stdout.write(lines.join("\n"))
