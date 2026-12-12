import { Articles, type ArticlesContext } from '../../middleware/articles.server.ts'
import type { PageContext } from './render.tsx'

export function articlesOf(context: PageContext): ArticlesContext {
  return context.get(Articles) as ArticlesContext
}

export function formText(context: PageContext, name: string): string {
  let value = (context.get(FormData) as FormData).get(name)
  return typeof value === 'string' ? value : ''
}
