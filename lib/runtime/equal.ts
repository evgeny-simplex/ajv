// https://github.com/ajv-validator/ajv/issues/889

export default function equal(a: any, b: any): boolean {
  if (a === b) return true
  if (a && b && typeof a == "object" && typeof b == "object") {
    if (a.constructor !== b.constructor) {
      return Array.isArray(a) === Array.isArray(b) && equalByPrototype(a, b)
    }
    if (Array.isArray(a)) return equalItems(a, b)
    if (
      a.constructor === RegExp ||
      a.valueOf !== Object.prototype.valueOf ||
      a.toString !== Object.prototype.toString
    ) {
      return equalByPrototype(a, b)
    }
    return equalProperties(a, b)
  }
  return a !== a && b !== b
}

function equalByPrototype(a: any, b: any): boolean {
  const protoA: object | null = Object.getPrototypeOf(a)
  const protoB: object | null = Object.getPrototypeOf(b)
  if (protoA === null || protoB === null) return protoA === protoB && equalProperties(a, b)
  if (protoA.constructor !== protoB.constructor) return false
  if (Array.isArray(a)) return equalItems(a, b)
  if (protoA.constructor === RegExp) return a.source === b.source && a.flags === b.flags
  if (protoA.valueOf !== Object.prototype.valueOf) {
    return protoA.valueOf.call(a) === protoB.valueOf.call(b)
  }
  if (protoA.toString !== Object.prototype.toString) {
    return protoA.toString.call(a) === protoB.toString.call(b)
  }
  return equalProperties(a, b)
}

function equalItems(a: any[], b: any[]): boolean {
  let i = a.length
  if (i !== b.length) return false
  while (i-- !== 0) if (!equal(a[i], b[i])) return false
  return true
}

function equalProperties(a: any, b: any): boolean {
  const keys = Object.keys(a)
  let i = keys.length
  if (i !== Object.keys(b).length) return false
  while (i-- !== 0) if (!Object.prototype.hasOwnProperty.call(b, keys[i])) return false
  i = keys.length
  while (i-- !== 0) if (!equal(a[keys[i]], b[keys[i]])) return false
  return true
}

equal.code = 'require("ajv/dist/runtime/equal").default'
