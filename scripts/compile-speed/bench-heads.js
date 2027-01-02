"use strict"

const path = require("path")
const fs = require("fs")
const {spawnSync} = require("child_process")

const tasks = (process.env.TASKS || "openapi:warm").split(" ").filter(Boolean)
const initialRounds = Number(process.env.ROUNDS || 10)
const batchRounds = 4
const deadline = Date.now() + Number(process.env.DEADLINE_MIN || 15) * 60000
const builds = process.env.BUILDS || path.resolve(__dirname, "../../../builds")
const measureScript = path.join(__dirname, "measure.js")
const configs = (process.env.CONFIGS || "base base2 head").split(" ")
const [ref, aa, ...heads] = configs
const configBuilds = Object.fromEntries(configs.map((c) => [c, c.split("+")]))
const maxWidth = Number(process.env.MAX_WIDTH || 0.03)
const resamples = 10000

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const rand = random(20261226)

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
  const [workload, kind] = task.split(":")
  const [build, variant] = configBuilds[config]
  const nodeArgs = kind === "validategc" ? ["--expose-gc"] : []
  const args = [...nodeArgs, measureScript, path.join(builds, build), workload, kind]
  if (variant) args.push(variant)
  const out = spawnSync(process.execPath, args, {encoding: "utf8", env: process.env})
  try {
    const result = JSON.parse(out.stdout)
    if (result.error) throw new Error(result.error)
    if (!result.correct) throw new Error("wrong result")
    return result.unit === "ms" ? result.value : 1e6 / result.value
  } catch (e) {
    throw new Error(`${config} ${task}: ${e.message} ${(out.stderr || "").slice(0, 300)}`)
  }
}

const rows = Object.fromEntries(tasks.map((t) => [t, {rounds: [], error: undefined}]))

function runRound(task) {
  const ms = {}
  for (const config of shuffle(configs)) ms[config] = measure(config, task)
  rows[task].rounds.push(ms)
}

function evaluate(row) {
  const r = row.rounds
  const speed = Object.fromEntries(heads.map((h) => [h, bootstrap(r.map((x) => x[ref] / x[h]))]))
  return {
    speed,
    aa: bootstrap(r.map((x) => x[ref] / x[aa])),
    time: Object.fromEntries(configs.map((c) => [c, median(r.map((x) => x[c]))])),
    valid(a = this.aa) {
      return a.low >= 0.97 && a.high <= 1.03 && heads.every((h) => speed[h].high - speed[h].low <= maxWidth)
    },
  }
}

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

let pending = tasks.filter((t) => !rows[t].error && !evaluate(rows[t]).valid())
while (pending.length > 0 && Date.now() < deadline) {
  for (const task of pending) {
    try {
      for (let i = 0; i < batchRounds && Date.now() < deadline; i++) runRound(task)
      progress(`${task}: ${rows[task].rounds.length} rounds, valid: ${evaluate(rows[task]).valid()}`)
    } catch (e) {
      rows[task].error = e.message
      progress(`${task}: ${e.message}`)
    }
    if (Date.now() >= deadline) break
  }
  pending = pending.filter((t) => !rows[t].error && !evaluate(rows[t]).valid())
}

const f3 = (x) => x.toFixed(3)
const ms = (x) => (x >= 100 ? x.toFixed(1) : x >= 10 ? x.toFixed(2) : x.toFixed(3))
const ci = ({median: m, low, high}, f) => `${f(m)} [${f(low)}, ${f(high)}]`

const lines = [
  `Configurations: ${configs.map((c) => `${c} = ${configBuilds[c].join(" with ")}`).join(", ")}.`,
  `Per round, ${configs.join(", ")} run interleaved in fresh processes in a shuffled order; ${aa} is ${ref} again (A/A).`,
  `Values: median over rounds [95% bootstrap CI, ${resamples} resamples]. Speed-up = ${ref} / head time per round.`,
  `A row is resolved when the A/A CI lies within [0.97, 1.03] and every speed-up CI is at most ${maxWidth} wide.`,
  "",
  `| workload | kind | ${ref}, ms | ${heads.map((h) => `${h}, ms | ${h} speed-up`).join(" | ")} | A/A | rounds | status |`,
  `|---|---|---|${heads.map(() => "---|---").join("|")}|---|---|---|`,
]
const json = {}
for (const task of tasks) {
  const [workload, kind] = task.split(":")
  const row = rows[task]
  if (row.error) {
    lines.push(`| ${workload} | ${kind} | error: ${row.error.replace(/\|/g, "/").replace(/\n/g, " ")} |`)
    continue
  }
  const e = evaluate(row)
  json[task] = {...e, rounds: row.rounds}
  const status = e.valid() ? "resolved" : "unresolved"
  const cols = heads.map((h) => `${ms(e.time[h])} | ${ci(e.speed[h], f3)}`).join(" | ")
  lines.push(
    `| ${workload} | ${kind} | ${ms(e.time[ref])} | ${cols} | ${ci(e.aa, f3)} | ${row.rounds.length} | ${status} |`
  )
}
fs.writeFileSync(process.env.BENCH_JSON || "bench.json", JSON.stringify(json, null, 2))
process.stdout.write(lines.join("\n") + "\n")
