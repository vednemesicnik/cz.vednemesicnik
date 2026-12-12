/**
 * `remix/assert` for a test whose values hold a `Temporal` one. A `Temporal` value has no own
 * properties, so the deep comparisons of `remix/assert` and `node:assert` take any two of one type
 * as equal: `{ at: 2026-01-01 }` equals `{ at: 2027-01-01 }`. The three below compare each as its
 * type and text; everything else is `remix/assert` itself.
 */

import * as assert from 'remix/assert'

export * from 'remix/assert'

type Message = Parameters<typeof assert.deepEqual>[2]

/** `deepEqual` that tells one time from another. */
export function deepEqual<T>(actual: unknown, expected: T, message?: Message): asserts actual is T {
  assert.deepEqual(withReadableTimes(actual), withReadableTimes(expected), message)
}

/** `partialDeepEqual` that tells one time from another. */
export function partialDeepEqual(actual: unknown, expected: unknown, message?: Message): void {
  assert.partialDeepEqual(withReadableTimes(actual), withReadableTimes(expected), message)
}

/** `notDeepEqual` that tells one time from another. */
export function notDeepEqual(actual: unknown, expected: unknown, message?: Message): void {
  assert.notDeepEqual(withReadableTimes(actual), withReadableTimes(expected), message)
}

/**
 * A copy of the value with every `Temporal` one as text with its type, so an instant never equals
 * the string it prints as. Only arrays, maps, sets and objects without a class tag of their own are
 * copied; any other value is handed over as it is.
 */
function withReadableTimes(value: unknown, copies = new Map<object, unknown>()): unknown {
  if (typeof value !== 'object' || value === null) return value
  if (copies.has(value)) return copies.get(value)

  let tag = Object.prototype.toString.call(value).slice('[object '.length, -1)
  if (tag.startsWith('Temporal.')) return `${tag} ${String(value)}`

  if (value instanceof Map) {
    let copy = new Map()
    copies.set(value, copy)
    for (let [key, item] of value) {
      copy.set(withReadableTimes(key, copies), withReadableTimes(item, copies))
    }
    return copy
  }
  if (value instanceof Set) {
    let copy = new Set()
    copies.set(value, copy)
    for (let item of value) copy.add(withReadableTimes(item, copies))
    return copy
  }
  if (!Array.isArray(value) && tag !== 'Object') return value

  /* The prototype is part of a strict comparison, and a hole in an array is not `undefined`. */
  let copy = Array.isArray(value) ? [] : Object.create(Object.getPrototypeOf(value))
  if (Array.isArray(value)) copy.length = value.length
  copies.set(value, copy)
  for (let key of Reflect.ownKeys(value)) {
    if (!Object.prototype.propertyIsEnumerable.call(value, key)) continue
    copy[key] = withReadableTimes(Reflect.get(value, key), copies)
  }
  return copy
}
