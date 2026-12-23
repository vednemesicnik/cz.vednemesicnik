import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  activityLinkSecret,
  articleTemplateDocumentId,
  isProduction,
  replyCheckEndpoint,
} from './environment.server.ts'

describe('isProduction', () => {
  it('is production unless NODE_ENV names development or test', () => {
    assert.equal(isProduction({ NODE_ENV: 'production' }), true)
    assert.equal(isProduction({}), true)
    assert.equal(isProduction({ NODE_ENV: '' }), true)
    assert.equal(isProduction({ NODE_ENV: 'staging' }), true)
    assert.equal(isProduction({ NODE_ENV: 'development' }), false)
    assert.equal(isProduction({ NODE_ENV: 'test' }), false)
  })

  it('refuses the development fallbacks when NODE_ENV is missing', () => {
    assert.throws(() => articleTemplateDocumentId({}), {
      message: 'Chybí povinná proměnná prostředí ARTICLE_TEMPLATE_DOCUMENT_ID.',
    })
  })

  it('keeps the development fallbacks when NODE_ENV asks for them', () => {
    assert.equal(articleTemplateDocumentId({ NODE_ENV: 'test' }), '')
  })
})

describe('activityLinkSecret', () => {
  it('is required in production and has a value of its own outside it', () => {
    assert.throws(() => activityLinkSecret({ NODE_ENV: 'production' }), {
      message: 'Chybí povinná proměnná prostředí ACTIVITY_LINK_SECRET.',
    })
    assert.ok(activityLinkSecret({ NODE_ENV: 'test' }).length >= 32)
    let secret = 'the-activity-secret-of-the-test-0000'
    assert.equal(
      activityLinkSecret({ ACTIVITY_LINK_SECRET: secret, NODE_ENV: 'production' }),
      secret,
    )
  })

  it('refuses a secret shorter than 32 characters', () => {
    assert.throws(() =>
      activityLinkSecret({ ACTIVITY_LINK_SECRET: 'short', NODE_ENV: 'production' }),
    )
  })
})

describe('replyCheckEndpoint', () => {
  it('names each variable a deployment lacks, and does not refuse it', () => {
    let url = 'https://script.test/reply-check/exec'
    assert.deepEqual(
      replyCheckEndpoint({
        GAS_MAIL_REPLY_CHECK_SECRET: 's-1',
        GAS_MAIL_REPLY_CHECK_URL: url,
        NODE_ENV: 'production',
      }),
      { secret: 's-1', url },
    )
    assert.deepEqual(
      replyCheckEndpoint({ GAS_MAIL_REPLY_CHECK_URL: url, NODE_ENV: 'production' }),
      { missing: ['GAS_MAIL_REPLY_CHECK_SECRET'] },
    )
    assert.deepEqual(replyCheckEndpoint({ NODE_ENV: 'production' }), {
      missing: ['GAS_MAIL_REPLY_CHECK_URL', 'GAS_MAIL_REPLY_CHECK_SECRET'],
    })
  })
})
