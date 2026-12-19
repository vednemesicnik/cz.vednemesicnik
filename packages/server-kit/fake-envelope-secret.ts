/**
 * The secret two apps' fakes (`pnpm app:fake`) sign and verify their envelopes with, so that one
 * running fake can ask another: Portál's fake asks Publikace's or Schůzky's as its source. Outside production
 * only; a fake refuses to start there (`standalone/fake-server.server.ts`).
 */
export const FAKE_ENVELOPE_SECRET = 'fake-source-secret-of-at-least-32-characters'
