"use strict"

const path = require("path")
const {spawnSync} = require("child_process")

const mode = process.env.MODE || "validate"
const configs = (process.env.CONFIGS || "base base2 head").split(" ")
const [ref, aa, ...heads] = configs
const part = process.env.PART || "0/1"
const [partIndex, partCount] = part.split("/").map(Number)
const exclude = process.env.EXCLUDE ? new RegExp(process.env.EXCLUDE) : undefined
const builds = process.env.BUILDS || path.resolve(__dirname, "../../../builds")

let allTasks
let measureArgs
let unit
if (mode === "micro") {
  allTasks = Object.keys(require("./micro-variants").datasets)
  measureArgs = (config, task) => [path.join(__dirname, "micro-measure.js"), config, task]
  unit = "ns per name"
} else {
  const {workloads} = require("./validate-workloads")
  const pr = Number(process.env.PR)
  allTasks = Object.keys(workloads).filter((name) => workloads[name].pr.includes(pr))
  measureArgs = (config, task) => [path.join(__dirname, "validate-measure.js"), path.join(builds, config), task]
  unit = "µs per validation"
}
const tasks = allTasks
  .filter((name) => !exclude || !exclude.test(name))
  .filter((_, i) => i % partCount === partIndex)

const initialRounds = Number(process.env.ROUNDS || 12)
const batchRounds = 4
const deadline = Date.now() + Number(process.env.DEADLINE_MIN || 17) * 60000
const resamples = 10000

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const rand = random(20270102 + partIndex)

function shuffle(items) {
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

function bootstrap(values) {
  const boot = random(values.length * 7919)
  const medians = []
  for (let r = 0; r < resamples; r++) {
    const sample = values.map(() => values[Math.floor(boot() * values.length)])
    medians.push(median(sample))
  }
  medians.sort((a, b) => a - b)
  return {
    median: median(values),
    low: medians[Math.floor(resamples * 0.025)],
    high: medians[Math.ceil(resamples * 0.975) - 1],
  }
}

function measure(config, task) {
  const out = spawnSync(process.execPath, measureArgs(config, task), {encoding: "utf8"})
  try {
    const result = JSON.parse(out.stdout)
    if (result.error) throw new Error(result.error)
    return result
  } catch (e) {
    throw new Error(`${config} ${task}: ${e.message} ${(out.stderr || "").slice(0, 300)}`)
  }
}

const rows = Object.fromEntries(tasks.map((t) => [t, {rounds: [], error: undefined}]))

function runRound(task) {
  const values = {}
  const errors = {}
  for (const config of shuffle(configs)) {
    const result = measure(config, task)
    values[config] = mode === "micro" ? result.value : result.us
    errors[config] = result.errors
  }
  if (configs.some((c) => errors[c] !== errors[ref])) {
    throw new Error(`error counts differ: ${JSON.stringify(errors)}`)
  }
  rows[task].errors = errors[ref]
  rows[task].rounds.push(values)
}

function evaluate(row) {
  const r = row.rounds
  return {
    aa: bootstrap(r.map((x) => x[ref] / x[aa])),
    time: Object.fromEntries(configs.map((c) => [c, median(r.map((x) => x[c]))])),
    speed: Object.fromEntries(heads.map((h) => [h, bootstrap(r.map((x) => x[ref] / x[h]))])),
  }
}

const valid = (e) => e.aa.low >= 0.97 && e.aa.high <= 1.03

function progress(text) {
  const left = Math.round((deadline - Date.now()) / 1000)
  process.stderr.write(`${text} (${left} s left)\n`)
}

for (let i = 0; i < initialRounds; i++) {
  for (const task of shuffle(tasks)) {
    if (rows[task].error) continue
    try {
      runRound(task)
    } catch (e) {
      rows[task].error = e.message
      progress(`${task}: ${e.message}`)
    }
  }
  progress(`round ${i + 1}/${initialRounds}`)
}

let pending = tasks.filter((t) => !rows[t].error && !valid(evaluate(rows[t])))
while (pending.length > 0 && Date.now() < deadline) {
  for (const task of pending) {
    try {
      for (let i = 0; i < batchRounds && Date.now() < deadline; i++) runRound(task)
      progress(`${task}: ${rows[task].rounds.length} rounds, valid: ${valid(evaluate(rows[task]))}`)
    } catch (e) {
      rows[task].error = e.message
      progress(`${task}: ${e.message}`)
    }
    if (Date.now() >= deadline) break
  }
  pending = pending.filter((t) => !rows[t].error && !valid(evaluate(rows[t])))
}

const f3 = (x) => x.toFixed(3)
const t = (x) => (x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x >= 1 ? x.toFixed(2) : x.toFixed(3))
const ci = ({median: m, low, high}) => `${f3(m)} [${f3(low)}, ${f3(high)}]`

const lines = [
  `Mode ${mode}, part ${part}: ${configs.join(", ")} run in fresh processes in a shuffled order per round; ${aa} is ${ref} again (A/A).`,
  `Values: median over rounds [95% bootstrap CI, ${resamples} resamples], ${unit}; speed-up = ${ref} / variant time per round.`,
  "A row is valid when its A/A CI lies within [0.97, 1.03].",
  "",
  `| input | ${ref} | ${heads.map((h) => `${h} | ${h} speed-up`).join(" | ")} | A/A | rounds | status |`,
  `|---|---|${heads.map(() => "---|---").join("|")}|---|---|---|`,
]
for (const task of tasks) {
  const row = rows[task]
  if (row.error) {
    lines.push(`| ${task} | error: ${row.error.replace(/\|/g, "/").replace(/\n/g, " ")} |`)
    continue
  }
  const e = evaluate(row)
  const status = valid(e) ? "valid" : "not measured (A/A CI too wide)"
  const cols = heads.map((h) => `${t(e.time[h])} | ${ci(e.speed[h])}`).join(" | ")
  lines.push(`| ${task} | ${t(e.time[ref])} | ${cols} | ${ci(e.aa)} | ${row.rounds.length} | ${status} |`)
}
process.stdout.write(lines.join("\n") + "\n")
