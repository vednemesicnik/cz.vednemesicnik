import { Auth } from 'remix/middleware/auth'
import { createContextKey, type Middleware } from 'remix/router'

import type { SuggestionStore } from '../data/suggestions.server.ts'
import { now } from '../domain/time.ts'
import type { Person } from './auth.server.ts'

/** The proposals for the roster, for the actions under `/newsroom`. */
export const Suggestions = createContextKey<SuggestionStore>()

/** Handed in rather than built here, so a test runs on its own database. */
export function loadSuggestions(
  suggestions: SuggestionStore,
): Middleware<{ key: typeof Suggestions; property: 'suggestions'; value: SuggestionStore }> {
  return (context, next) => {
    context.set(Suggestions, suggestions)
    return next()
  }
}

/**
 * How many proposals for the roster wait, for the number beside _Redakce_ in the panel (`16l`),
 * whatever the list searches for. The panel reads it from the request it is drawn in.
 */
export const SuggestionCount = createContextKey<number>(0)

/** Only for a signed-in editor-in-chief: nobody else's panel has _Redakce_. */
export function loadSuggestionCount(
  suggestions: SuggestionStore,
): Middleware<{ key: typeof SuggestionCount; property: 'suggestionCount'; value: number }> {
  return async (context, next) => {
    let state = context.get(Auth)
    if (state?.ok === true && (state.identity as Person).isEditor) {
      context.set(SuggestionCount, await suggestions.count(now()))
    }
    return next()
  }
}
