import { html } from 'remix/html-template'

import type { ScheduledJob } from './scheduled-job.ts'

/** The panel of an app's fake for its background jobs, and what its forms do. */
export type FakeJobControls<Key extends string> = {
  /** Does what the form sent to that path asks; `false` for a path or a job there is not. */
  change(
    pathname: string,
    request: Request,
    run: (job: Key, workAt: Temporal.Instant) => Promise<void>,
  ): Promise<boolean>
  /** Whether that job is to fail, which the app's `failingWork()` asks. */
  fails(job: Key): boolean
  /** The panel, with the app's own sentence on what _days later_ is good for. */
  section(example: string): ReturnType<typeof html>
}

/**
 * Lets the page of controls (`fakeControlsPage()`) run each of `jobs` at once, on the present or on
 * a later day, and make it fail until told not to. Its forms go under `controlsPath` + `/jobs/`.
 */
export function createFakeJobControls<Key extends string>(
  controlsPath: string,
  jobs: readonly ScheduledJob<Key>[],
): FakeJobControls<Key> {
  let failures = new Set<Key>()

  function row({ key, name }: ScheduledJob<Key>) {
    let fails = failures.has(key)
    return html`<li>
      <form action="${controlsPath}/jobs/run" method="post">
        <input name="job" type="hidden" value="${key}" />
        <button type="submit">Run ${name} now</button>
        <label
          >as if <input max="800" min="0" name="days" type="number" value="0" /> days later</label
        >
      </form>
      <form action="${controlsPath}/jobs/fail" method="post">
        <input name="job" type="hidden" value="${key}" />
        <button type="submit">${fails ? 'Let it succeed' : 'Make it fail'}</button>
      </form>
      ${fails ? html`<strong>(fails)</strong>` : ''}
    </li>`
  }

  return {
    async change(pathname, request, run) {
      let form = await request.formData()
      let job = jobs.find(({ key }) => key === form.get('job'))
      if (job === undefined) return false
      if (pathname === `${controlsPath}/jobs/run`) {
        let days = Number(form.get('days')) || 0
        await run(job.key, Temporal.Now.instant().add({ hours: 24 * days }))
        return true
      }
      if (pathname !== `${controlsPath}/jobs/fail`) return false
      if (!failures.delete(job.key)) failures.add(job.key)
      return true
    },

    fails: (job) => failures.has(job),

    section: (example) =>
      html`<section>
        <h2>Background jobs</h2>
        <p>
          <em>Run now</em> is a run of the schedule, recorded as one. <em>Days later</em> moves only
          what the job works with, the rest of the app stays in the present: ${example}
        </p>
        <ul>
          ${jobs.map(row)}
        </ul>
      </section>`,
  }
}
