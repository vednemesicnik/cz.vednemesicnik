/** The same address with `?retry=1`, which asks the membership script again (_Zkusit znovu_). */
export function retryHref(url: URL): string {
  let again = new URL(url)
  again.searchParams.set('retry', '1')
  return `${again.pathname}${again.search}`
}
