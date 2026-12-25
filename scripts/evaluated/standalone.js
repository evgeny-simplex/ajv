"use strict"

const path = require("path")
const fs = require("fs")
const workloads = require(process.env.WORKLOADS_FILE || "./workloads")

const [buildDir, workloadName, outFile] = process.argv.slice(2)
const META = "https://json-schema.org/draft/2020-12/schema"
const dist = path.resolve(buildDir, "dist")
const Ajv2020 = require(path.join(dist, "2020")).default
const standaloneCode = require(path.join(dist, "standalone")).default

const ajv = new Ajv2020({strict: false, logger: false, code: {source: true}})
const {schema, meta} = workloads.ajv[workloadName]
const validate = meta ? ajv.getSchema(META) : ajv.compile(schema)
const code = standaloneCode(ajv, validate).split('require("ajv/dist/').join(`require(${JSON.stringify(dist + "/")} + "`)
fs.mkdirSync(path.dirname(outFile), {recursive: true})
fs.writeFileSync(outFile, code)
