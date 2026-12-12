import type { ArticleFixSetup } from '../../drive/article-fixes.server.ts'
import { articlesOf } from './page-context.ts'
import { issuesOf, type PageContext } from './render.tsx'

/** What the fixes of an article need: the article's setup and the issue's files on Drive. */
export function articleFixSetupOf(context: PageContext): ArticleFixSetup {
  return { ...articlesOf(context).setup, files: issuesOf(context).setup.files }
}
