"use strict"

const path = require("path")
const fs = require("fs")
const {spawnSync} = require("child_process")

const kind = process.env.KIND || "validate"
const names = (process.env.WORKLOADS || "").split(" ").filter(Boolean)
const initialRounds = Number(process.env.ROUNDS || 12)
const batchRounds = 4
const deadline = Date.now() + Number(process.env.DEADLINE_MIN || 18) * 60000
const builds = path.resolve(__dirname, "../../../builds")
const measureScript = path.join(__dirname, process.env.MEASURE_SCRIPT || "measure.js")
const standaloneScript = path.join(__dirname, "standalone.js")
const configs = ["base", "base2", "head"]
const resamples = 10000
const validation = kind !== "compile"

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const rand = random(20261225)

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

function measure(config, workload) {
  const args = [
    measureScript,
    path.join(builds, config),
    workload,
    workload === "meta" ? "meta" : kind,
  ]
  const out = spawnSync(process.execPath, args, {encoding: "utf8", env: process.env})
  try {
    const result = JSON.parse(out.stdout)
    if (result.error) throw new Error(result.error)
    if (!result.correct) throw new Error("wrong result")
    return result.unit === "ms" ? result.value * 1e6 : 1e9 / result.value
  } catch (e) {
    throw new Error(`${config} ${workload}: ${e.message} ${(out.stderr || "").slice(0, 200)}`)
  }
}

const rows = Object.fromEntries(names.map((n) => [n, {rounds: [], error: undefined}]))

function standaloneModule(config, name) {
  const dir = path.join(builds, config)
  const file = path.join(dir, "standalone", `${name}.js`)
  const out = spawnSync(process.execPath, [standaloneScript, dir, name, file], {
    encoding: "utf8",
    env: process.env,
  })
  if (out.status !== 0) throw new Error(`${config} ${name}: ${(out.stderr || "").slice(0, 200)}`)
  const {functions, inModule, runtime} = JSON.parse(out.stdout)
  process.stderr.write(
    `${config} ${name}: ${functions} functions equal to the measured ones, ${inModule} in the module, runtime: ${
      runtime.join(", ") || "none"
    }, from ${path.join(dir, "dist")}\n`
  )
  return fs.readFileSync(file, "utf8").split(JSON.stringify(path.join(dir, "dist") + "/")).join("")
}

const sameCode = {}
if (kind === "standalone") {
  for (const name of names) {
    try {
      const [base, base2, head] = configs.map((config) => standaloneModule(config, name))
      if (base !== base2) throw new Error("base and base2 generate different code")
      sameCode[name] = base === head ? "same" : "changed"
    } catch (e) {
      rows[name].error = e.message
    }
  }
}

function runRound(name) {
  const row = rows[name]
  const ns = {}
  for (const config of shuffle(configs)) ns[config] = measure(config, name)
  row.rounds.push(ns)
}

function evaluate(row) {
  const r = row.rounds
  const speed = bootstrap(r.map((x) => x.base / x.head))
  const aa = bootstrap(r.map((x) => x.base / x.base2))
  const added = bootstrap(r.map((x) => x.head - x.base))
  const aaDiff = bootstrap(r.map((x) => x.base2 - x.base))
  const baseNs = median(r.map((x) => x.base))
  const headNs = median(r.map((x) => x.head))
  const valid =
    (aa.low >= 0.97 && aa.high <= 1.03) || (baseNs < 2 && aaDiff.low >= -0.1 && aaDiff.high <= 0.1)
  return {speed, aa, added, aaDiff, baseNs, headNs, valid}
}

function progress(text) {
  const left = Math.round((deadline - Date.now()) / 1000)
  process.stderr.write(`${text} (${left} s left)\n`)
}

for (const name of names) {
  if (rows[name].error) continue
  try {
    for (let i = 0; i < initialRounds; i++) runRound(name)
    progress(`${name}: ${initialRounds} rounds, valid: ${evaluate(rows[name]).valid}`)
  } catch (e) {
    rows[name].error = e.message
    progress(`${name}: ${e.message}`)
  }
}

let pending = names.filter((n) => !rows[n].error && !evaluate(rows[n]).valid)
while (pending.length > 0 && Date.now() < deadline) {
  for (const name of pending) {
    try {
      for (let i = 0; i < batchRounds && Date.now() < deadline; i++) runRound(name)
      progress(`${name}: ${rows[name].rounds.length} rounds, valid: ${evaluate(rows[name]).valid}`)
    } catch (e) {
      rows[name].error = e.message
      progress(`${name}: ${e.message}`)
    }
    if (Date.now() >= deadline) break
  }
  pending = pending.filter((n) => !rows[n].error && !evaluate(rows[n]).valid)
}

const unit = validation ? "ns" : "ms"
const scale = validation ? 1 : 1e-6
const num = (x) => (validation ? x.toFixed(x < 10 ? 2 : 1) : (x * scale).toFixed(4))
const ci = ({median: m, low, high}, f) => `${f(m)} [${f(low)}, ${f(high)}]`
const ratio = (x) => x.toFixed(3)
const signed = (x) => (x >= 0 ? "+" : "") + num(x)

const lines = [
  `Kind: ${kind}. Per round, the builds run interleaved in fresh processes in a shuffled order;` +
    ` ratios are speeds per round; median [95% bootstrap CI, ${resamples} resamples].` +
    " A row is valid when the A/A CI is within [0.97, 1.03], or, for a base under 2 ns per call," +
    " when the A/A difference CI is within ±0.1 ns.",
  "",
  `| workload | generated code | base, ${unit} per call | head, ${unit} per call | head / base | added ${unit} | A/A | rounds | status |`,
  "|---|---|---|---|---|---|---|---|---|",
]
const json = {}
for (const name of names) {
  const row = rows[name]
  const code = sameCode[name] || ""
  if (row.error) {
    lines.push(
      `| ${name} | ${code} | | | | | | ${row.rounds.length} | error: ${row.error.replace(/\|/g, "/")} |`
    )
    continue
  }
  const e = evaluate(row)
  json[name] = {...e, code, rounds: row.rounds}
  const status = e.valid ? "valid" : "not measured (A/A CI too wide)"
  lines.push(
    `| ${name} | ${code} | ${num(e.baseNs)} | ${num(e.headNs)} | ${ci(e.speed, ratio)} | ${ci(
      e.added,
      signed
    )} | ${ci(e.aa, ratio)} | ${row.rounds.length} | ${status} |`
  )
}
fs.writeFileSync("bench-ci.json", JSON.stringify(json, null, 2))
process.stdout.write(lines.join("\n") + "\n")
