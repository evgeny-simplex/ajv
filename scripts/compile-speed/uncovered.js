"use strict"

const fs = require("fs")

const [lcovPath] = process.argv.slice(2)
const out = []
let file
for (const line of fs.readFileSync(lcovPath, "utf8").split("\n")) {
  if (line.startsWith("SF:")) file = line.slice(3)
  if (!line.startsWith("BRDA:")) continue
  const [lineNo, block, branch, taken] = line.slice(5).split(",")
  if (taken !== "0" && taken !== "-") continue
  const source = fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n")[lineNo - 1].trim() : ""
  out.push(`${file.replace(process.cwd() + "/", "")} | ${source} | arm ${block}.${branch}`)
}
for (const l of out) console.log(l)
console.log(`uncovered branch arms: ${out.length}`)
