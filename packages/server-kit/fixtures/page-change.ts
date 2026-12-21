/** What a page draws for a page change that waits or fails in the browser. */
export type DrawnPageChange = {
  /** What the toast of a failed page change is told, `null` where the page draws none. */
  failure: { isSendSaidByPage: boolean; pageHref: string | null } | null
  /** Whether a dialog on the page has its own place for the failure. */
  isFailureInDialog: boolean
  /** Whether the line of a page change that waits is on the page. */
  isWaitDrawn: boolean
  /** Where the page's forms lead after a send that got no answer (`returnMark`). */
  returnHrefs: string[]
}

type Island = { exportName: string; props: unknown }

/** Reads those parts out of a page's HTML, where the browser runtime finds its islands. */
export function readPageChange(html: string): DrawnPageChange {
  let data = /<script type="application\/json" id="rmx-data">(.*?)<\/script>/s.exec(html)?.[1]
  let islands = Object.values<Island>(JSON.parse(data ?? '{}').h ?? {})
  let find = (name: string) => islands.find((island) => island.exportName === name)
  return {
    failure: (find('PageChangeFailure')?.props as DrawnPageChange['failure']) ?? null,
    isFailureInDialog: find('PageChangeFailureCallout') !== undefined,
    isWaitDrawn: find('PageChangeWait') !== undefined,
    returnHrefs: [...html.matchAll(/data-return="([^"]*)"/g)].map(([, href = '']) => href),
  }
}
