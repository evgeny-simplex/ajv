"use strict"
const fs = require("fs")
const path = require("path")
const {spawnSync} = require("child_process")
const cases = require("./jtd-focus-cases.cjs")

const [masterDir, branchDir, outDir] = process.argv.slice(2)
const prettier = require(path.resolve(branchDir, "node_modules/prettier"))

function validatorCode(dir, schema, opts) {
  const Ajv = require(path.resolve(dir, "dist/jtd"))
  const standaloneCode = require(path.resolve(dir, "dist/standalone"))
  const ajv = new Ajv({...opts, code: {source: true}})
  return standaloneCode(ajv, ajv.compile(schema))
}

function format(code) {
  return prettier.format(code, {parser: "babel", printWidth: 100, semi: false, bracketSpacing: false})
}

async function main() {
  fs.mkdirSync(outDir, {recursive: true})
  for (const [i, {name, schema}] of cases.entries()) {
    for (const opts of [{}, {allErrors: true}]) {
      const master = await format(validatorCode(masterDir, schema, opts))
      const fix = await format(validatorCode(branchDir, schema, opts))
      const label = Object.keys(opts).length ? "allErrors" : "default"
      const masterFile = path.join(outDir, `${i}-${label}-master.js`)
      const fixFile = path.join(outDir, `${i}-${label}-fix.js`)
      fs.writeFileSync(masterFile, master)
      fs.writeFileSync(fixFile, fix)
      console.log(`===== ${name} | ${label} | ${master === fix ? "identical" : "different"}`)
      console.log(spawnSync("diff", ["-u", masterFile, fixFile]).stdout.toString())
    }
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
