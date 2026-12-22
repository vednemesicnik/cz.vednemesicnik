import { describe, expect, test } from 'vitest'

import {
  editAuthorRecordSchema,
  lockedNameAuthorRecordSchema,
} from './author-record-schema'

const record = { bio: 'Píše o knihách.', loadedRoleId: 'role', roleId: 'role' }

describe('editAuthorRecordSchema', () => {
  test('refuses a missing and a one-letter name', () => {
    expect(editAuthorRecordSchema.safeParse(record).success).toBe(false)
    expect(
      editAuthorRecordSchema.safeParse({ ...record, name: 'X' }).success,
    ).toBe(false)
  })
})

describe('lockedNameAuthorRecordSchema', () => {
  test('takes the record without the name', () => {
    expect(lockedNameAuthorRecordSchema.parse(record)).toEqual(record)
  })

  test('keeps the rules of the other fields', () => {
    expect(
      lockedNameAuthorRecordSchema.safeParse({
        ...record,
        bio: 'a'.repeat(5000),
      }).success,
    ).toBe(false)
  })
})
