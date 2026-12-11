import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/*
 * Writes `public/tokens.css`, the design system's values as the Remix apps' pages declare them,
 * from the copy in `ds/`: every value of `ds/tokens.json` and the composites at the head of
 * `ds/components/bundle.css`. The design system's own `tokens.css` themes with `[data-theme]`
 * blocks, which only a switch would set; here a value that differs by theme is one
 * `light-dark(<light>, <dark>)`, so a page follows the system's mode with no script and a frame
 * drawn in one mode sets `color-scheme` on itself (log 0100). Run `pnpm ui:tokens` after a
 * refresh; `generate.test.ts` fails while the file is behind the copy.
 */

const PACKAGE = join(dirname(fileURLToPath(import.meta.url)), '..')

export const TOKENS_JSON = join(PACKAGE, 'ds/tokens.json')
export const BUNDLE_CSS = join(PACKAGE, 'ds/components/bundle.css')
export const TOKENS_CSS = join(PACKAGE, 'public/tokens.css')

type Themed = { light: string; dark: string }
type Token = { name: string; value: string | Themed }
type Font = { family: string; file: string; weight: string; style: string }

type Tokens = {
  color: { tokens: Token[] }
  shadow: { tokens: Token[] }
  type: { fonts: Font[]; families: Record<string, string> }
} & Record<string, { tokens?: Token[] }>

/** The families of plain values, in the order the design system's `tokens.css` declares them. */
const PLAIN_FAMILIES = [
  'spacing',
  'radius',
  'fontWeight',
  'lineHeight',
  'letterSpacing',
  'transition',
  'zIndex',
  'document',
]

/**
 * Where the composites begin and end in `bundle.css`: after the theme's `color-scheme` rules,
 * which `:root` here sets once for both modes, and before the components' classes, which the
 * components carry in their own `css()` (log 0120).
 */
const COMPOSITES_START = '/* Composites'
const COMPOSITES_END =
  '/* ============================================================\n   Components'

/** `{color-violet-500}` as the custom property it names; any other value as written. */
function reference(value: string): string {
  let alias = /^\{([a-z0-9-]+)\}$/.exec(value)
  return alias ? `var(--${alias[1]})` : value
}

/** Splits a list at its top-level commas, leaving those inside `rgba(…)` alone. */
function splitTopLevel(list: string): string[] {
  let parts: string[] = []
  let depth = 0
  let start = 0
  for (let index = 0; index < list.length; index++) {
    let character = list[index]
    if (character === '(') depth++
    else if (character === ')') depth--
    else if (character === ',' && depth === 0) {
      parts.push(list.slice(start, index).trim())
      start = index + 1
    }
  }
  parts.push(list.slice(start).trim())
  return parts
}

const SHADOW_COLOR = /(rgba?\([^)]*\)|#[0-9a-f]{3,8}\b|\{[a-z0-9-]+\})/gi

/**
 * One shadow for both modes: `light-dark()` goes around each colour, since a whole shadow is not
 * a colour. The two must share their geometry, which the design system keeps.
 */
function themedShadow(name: string, { light, dark }: Themed): string {
  let lightLayers = splitTopLevel(light)
  let darkLayers = splitTopLevel(dark)
  if (lightLayers.length !== darkLayers.length) {
    throw new Error(`--${name}: the light and dark shadows have different layers`)
  }
  return lightLayers
    .map((lightLayer, index) => {
      let darkLayer = darkLayers[index]!
      let lightColors = lightLayer.match(SHADOW_COLOR) ?? []
      let darkColors = darkLayer.match(SHADOW_COLOR) ?? []
      if (
        lightLayer.replace(SHADOW_COLOR, '#') !== darkLayer.replace(SHADOW_COLOR, '#') ||
        lightColors.length !== darkColors.length
      ) {
        throw new Error(`--${name}: the light and dark shadows differ in more than colour`)
      }
      let colorIndex = 0
      return lightLayer.replace(SHADOW_COLOR, () => {
        let pair = `light-dark(${reference(lightColors[colorIndex]!)}, ${reference(darkColors[colorIndex]!)})`
        colorIndex++
        return pair
      })
    })
    .join(', ')
}

function themedColor({ light, dark }: Themed): string {
  return light === dark ? reference(light) : `light-dark(${reference(light)}, ${reference(dark)})`
}

function declaration(name: string, value: string): string {
  return `  --${name}: ${value};`
}

function composites(bundleCss: string): string {
  let start = bundleCss.indexOf(COMPOSITES_START)
  let end = bundleCss.indexOf(COMPOSITES_END)
  if (start === -1 || end === -1 || end < start) {
    throw new Error('ds/components/bundle.css: the composites block is not where it was')
  }
  return bundleCss.slice(start, end).trimEnd()
}

/**
 * The stylesheet the pages link, from the copy's `tokens.json` and `components/bundle.css`.
 *
 * @param tokensJson The text of `ds/tokens.json`.
 * @param bundleCss The text of `ds/components/bundle.css`.
 * @returns The text of `public/tokens.css`.
 */
export function generateTokens(tokensJson: string, bundleCss: string): string {
  let tokens = JSON.parse(tokensJson) as Tokens
  let lines: string[] = [
    '/*',
    ' * Generated by tokens/generate.ts from ds/tokens.json and the composites of',
    ' * ds/components/bundle.css: do not edit. Run `pnpm ui:tokens` after a refresh of ds/.',
    ' */',
    '',
  ]

  for (let font of tokens.type.fonts) {
    lines.push(
      '@font-face {',
      `  font-family: ${font.family};`,
      `  font-style: ${font.style};`,
      `  font-weight: ${font.weight};`,
      '  font-display: swap;',
      `  src: url('../ds/${font.file}') format('woff2');`,
      '}',
      '',
    )
  }

  lines.push(':root {', '  color-scheme: light dark;')
  for (let token of tokens.color.tokens) {
    let value = typeof token.value === 'string' ? reference(token.value) : themedColor(token.value)
    lines.push(declaration(token.name, value))
  }
  for (let token of tokens.shadow.tokens) {
    let value =
      typeof token.value === 'string' ? token.value : themedShadow(token.name, token.value)
    lines.push(declaration(token.name, value))
  }
  for (let family of PLAIN_FAMILIES) {
    for (let token of tokens[family]?.tokens ?? []) {
      if (typeof token.value !== 'string') {
        throw new Error(`--${token.name}: only colours and shadows differ by theme`)
      }
      lines.push(declaration(token.name, token.value))
    }
  }
  for (let [name, stack] of Object.entries(tokens.type.families)) {
    lines.push(declaration(`font-${name}`, stack))
  }
  lines.push('}', '', composites(bundleCss), '')

  return lines.join('\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let [tokensJson, bundleCss] = await Promise.all([
    readFile(TOKENS_JSON, 'utf8'),
    readFile(BUNDLE_CSS, 'utf8'),
  ])
  await writeFile(TOKENS_CSS, generateTokens(tokensJson, bundleCss))
}
