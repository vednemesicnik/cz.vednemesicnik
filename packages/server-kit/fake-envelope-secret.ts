/**
 * The secret the apps' fakes (`pnpm app:fake`) share to sign and verify their envelopes, so that
 * one running fake can ask another: Portál's fake asks Publikace's, Žádosti's, Schůzky's and Úkoly's
 * as its sources. Outside production only; a fake refuses to start there
 * (`standalone/fake-server.server.ts`).
 */
export const FAKE_ENVELOPE_SECRET = 'fake-source-secret-of-at-least-32-characters'
