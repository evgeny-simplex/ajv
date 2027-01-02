"use strict"

const fs = require("fs")

const [diffFile, lcovFile] = process.argv.slice(2)

const changed = {}
let file
for (const line of fs.readFileSync(diffFile, "utf8").split("\n")) {
  if (line.startsWith("+++ b/")) file = line.slice(6)
  const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line)
  if (!hunk) continue
  const start = Number(hunk[1])
  const count = hunk[2] === undefined ? 1 : Number(hunk[2])
  for (let n = start; n < start + count; n++) (changed[file] ??= []).push(n)
}

const records = fs.readFileSync(lcovFile, "utf8").split("end_of_record")
let notRun = 0
for (const [file, lines] of Object.entries(changed)) {
  const record = records.find((r) => {
    const sf = /^SF:(.*)$/m.exec(r)
    return sf && (sf[1] === file || sf[1].endsWith(`/${file}`))
  })
  if (!record) {
    const base = file.split("/").pop().replace(/\.ts$/, "")
    const sfs = records.map((r) => /^SF:(.*)$/m.exec(r)).filter(Boolean).map((sf) => sf[1])
    const similar = sfs.filter((sf) => sf.includes(base))
    console.log(`${file}: not in ${lcovFile}; similar: ${(similar.length ? similar : sfs.slice(0, 3)).join(", ")}`)
    notRun++
    continue
  }
  const statements = new Map()
  const branches = new Map()
  for (const l of record.split("\n")) {
    const da = /^DA:(\d+),(\d+)/.exec(l)
    if (da) statements.set(Number(da[1]), Number(da[2]))
    const brda = /^BRDA:(\d+),\d+,\d+,(\S+)/.exec(l)
    if (brda) branches.set(Number(brda[1]), [...(branches.get(Number(brda[1])) || []), brda[2]])
  }
  for (const n of lines) {
    const s = statements.get(n)
    const b = branches.get(n) || []
    notRun += (s === 0 ? 1 : 0) + b.filter((t) => t === "-" || t === "0").length
    const sText = s === undefined ? "no statement" : `${s} runs`
    const bText = b.length ? `branch arm runs ${b.join(", ")}` : "no branch"
    console.log(`${file}:${n} ${sText}; ${bText}`)
  }
}
console.log(`statements and branch arms of changed lines that did not run: ${notRun}`)
