import { run } from 'remix/component'

/* Starts the browser runtime, which hydrates the page's island. */
run({
  async loadModule(moduleUrl, exportName) {
    let mod = await import(moduleUrl)
    return mod[exportName]
  },
})
