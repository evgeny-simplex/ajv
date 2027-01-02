"use strict"

const esc = (c) => (c === "~" ? "~0" : "~1")

const variants = {
  M: (key) => key.replace(/~/g, "~0").replace(/\//g, "~1"),
  M2: (key) => key.replace(/~/g, "~0").replace(/\//g, "~1"),
  P: (key) => {
    if (key.includes("~")) key = key.replace(/~/g, "~0")
    return key.includes("/") ? key.replace(/\//g, "~1") : key
  },
  S: (key) => key.replace(/[~/]/g, esc),
  C: (key) => (key.includes("~") || key.includes("/") ? key.replace(/[~/]/g, esc) : key),
}

const flat = (names) => JSON.parse(JSON.stringify(names))
const range = (n, f) => Array.from({length: n}, (_, i) => f(i))
const N = 1000

const datasets = {
  "short plain": () => flat(range(N, (i) => `package-${i % 100}`)),
  "long plain, 40 chars": () => flat(range(N, (i) => `a-long-property-name-for-benchmark-${String(i).padStart(5, "0")}`)),
  "with /": () => flat(range(N, (i) => `@scope/pkg${i % 100}`)),
  "with ~": () => flat(range(N, (i) => `pkg~${i % 100}`)),
  "with ~ and /": () => flat(range(N, (i) => `@scope~x/pkg${i % 100}`)),
  "mix, 95% plain": () =>
    flat(
      range(N, (i) => {
        const k = i % 100
        if (k < 95) return `package-${k}`
        if (k < 98) return `@scope/pkg${k}`
        if (k < 99) return `pkg~${k}`
        return `@scope~x/pkg${k}`
      })
    ),
}

const specialNames = ["", "~", "/", "~1", "~0", "//", "~~", "~/", "/~", "a/b", "a~b", "a~/b", "~01", "/~1"]

module.exports = {variants, datasets, specialNames}
