import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { localPath } from './local-path.ts'

describe('localPath', () => {
  it('keeps a path of this app with its query and hash', () => {
    assert.equal(localPath('/issues/12?tab=artworks#a3'), '/issues/12?tab=artworks#a3')
    assert.equal(localPath('/'), '/')
  })

  it('refuses nothing, a relative path and another site', () => {
    for (let value of [null, '', 'issues', 'https://external.test/', '//external.test/x']) {
      assert.equal(localPath(value), undefined, String(value))
    }
  })

  it('refuses what a browser would read as another site', () => {
    for (let value of ['/\\external.test', '/..//external.test', '/a\nb', '/a\u007fb']) {
      assert.equal(localPath(value), undefined, JSON.stringify(value))
    }
  })
})
