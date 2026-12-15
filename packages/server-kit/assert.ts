/**
 * `remix/assert` for the tests, which the lint keeps off the original. A `Temporal` value has no own
 * properties, so the deep comparisons of `remix/assert` and `node:assert` take any two of one type
 * as equal: `{ at: 2026-01-01 }` equals `{ at: 2027-01-01 }`. The three below compare each as its
 * type and text. Everything else is `remix/assert` itself, so `expect(…).toEqual(…)` and an object
 * given to `throws` or `rejects` still take two times of one type as equal.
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
 * A copy of the value with an object in place of every `Temporal` one, which says its type and
 * text. An object and not the text alone, so a set keeps two equal times as two. Arrays, maps, sets
 * and objects without a class tag of their own are copied; any other value is handed over as it is,
 * and a time inside it (an error's property) stays uncompared.
 */
function withReadableTimes(value: unknown, copies = new Map<object, object>()): unknown {
  if (typeof value !== 'object' || value === null) return value
  let copied = copies.get(value)
  if (copied !== undefined) return copied

  let tag = Object.prototype.toString.call(value).slice('[object '.length, -1)
  /* Never kept in `copies`: `remix/assert` takes a pair of objects it meets again as equal, even
     after they differed, so each place a time stands in gets an object of its own. */
  if (tag.startsWith('Temporal.')) return { [tag]: String(value) }

  let copy = emptyCopy(value, tag)
  if (copy === null) return value
  copies.set(value, copy)

  /* The built-in methods, since a subclass may change what its own ones store. */
  if (value instanceof Map) {
    for (let [key, item] of value) {
      Map.prototype.set.call(copy, withReadableTimes(key, copies), withReadableTimes(item, copies))
    }
  }
  if (value instanceof Set) {
    for (let item of value) Set.prototype.add.call(copy, withReadableTimes(item, copies))
  }
  for (let key of Reflect.ownKeys(value)) {
    if (!Object.prototype.propertyIsEnumerable.call(value, key)) continue
    Object.defineProperty(copy, key, {
      configurable: true,
      enumerable: true,
      value: withReadableTimes(Reflect.get(value, key), copies),
      writable: true,
    })
  }
  return copy
}

/** An empty value of the same kind, prototype and length, or `null` for a kind not copied. */
function emptyCopy(value: object, tag: string): object | null {
  let prototype = Object.getPrototypeOf(value)
  if (Array.isArray(value)) {
    /* By its length alone, so a hole stays a hole and not `undefined`. */
    return Object.setPrototypeOf(Object.assign([], { length: value.length }), prototype)
  }
  if (value instanceof Map) return Object.setPrototypeOf(new Map(), prototype)
  if (value instanceof Set) return Object.setPrototypeOf(new Set(), prototype)
  return tag === 'Object' ? Object.create(prototype) : null
}
