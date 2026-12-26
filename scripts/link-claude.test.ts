import {
  existsSync,
  globSync,
  lstatSync,
  readdirSync,
  readFileSync,
  realpathSync,
} from 'node:fs'
import { basename, dirname, matchesGlob } from 'node:path'

import { describe, expect, it } from 'vitest'

/** The rules of the repository and of every application, by their folder. */
const RULES = globSync([
  '.agents/rules/*/RULE.md',
  'apps/*/.agents/rules/*/RULE.md',
]).map((file) => dirname(file))

/** The globs a rule lists under `paths:`, or none. */
function pathsOf(rule: string): string[] {
  const [, frontmatter = ''] = readFileSync(`${rule}/RULE.md`, 'utf8').split(
    /^---$/m,
  )
  const [, list = ''] = frontmatter.split(/^paths:$/m)
  return [...list.matchAll(/^ {2}- ["'](.+)["']$/gm)].map((match) => match[1])
}

/** Where `pnpm claude:link` puts the link to a rule. */
function linkOf(rule: string): string {
  const [folder, app] = rule.split('/')
  const base = folder === 'apps' ? `.claude/rules/${app}` : '.claude/rules'
  return `${base}/${basename(rule)}`
}

describe('the links to the rules', () => {
  it.each(RULES)('%s is linked exactly when it names its files', (rule) => {
    const link = linkOf(rule)
    const isLinked = lstatSync(link, { throwIfNoEntry: false }) !== undefined

    expect(isLinked).toBe(pathsOf(rule).length > 0)
    if (isLinked) expect(realpathSync(link)).toBe(realpathSync(rule))
  })

  it("Publikace's rules name every Remix app", () => {
    const remixApps = readdirSync('apps').filter((app) =>
      existsSync(`apps/${app}/remix.json`),
    )
    const rules = RULES.filter((rule) => rule.startsWith('apps/publikace/'))

    expect(remixApps).toContain('publikace')
    for (const rule of rules) {
      for (const app of remixApps) {
        const file = `apps/${app}/app/ui/invoice.test.tsx`
        const isNamed = pathsOf(rule).some((glob) => matchesGlob(file, glob))
        expect(isNamed, `${rule} for ${app}`).toBe(true)
      }
    }
  })
})
