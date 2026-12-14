import { html } from 'remix/html-template'

import { CONTROLS_PATH } from './fake-controls.server.ts'
import { now } from './domain/time.ts'
import { type JobKey, jobByKey, JOBS } from './jobs/jobs.ts'

/** The jobs that fail until they are told not to, as the controls set them. */
export type FakeJobFailures = Set<JobKey>

/** The controls' section on the background jobs: each runs at once and can be made to fail. */
export function jobsSection(failures: FakeJobFailures) {
  let rows = JOBS.map(({ key, name }) => {
    let fails = failures.has(key)
    return html`<li>
      <form action="${CONTROLS_PATH}/jobs/run" method="post">
        <input name="job" type="hidden" value="${key}" />
        <button type="submit">Run ${name} now</button>
        <label
          >as if <input max="800" min="0" name="days" type="number" value="0" /> days later</label
        >
      </form>
      <form action="${CONTROLS_PATH}/jobs/fail" method="post">
        <input name="job" type="hidden" value="${key}" />
        <button type="submit">${fails ? 'Let it succeed' : 'Make it fail'}</button>
      </form>
      ${fails ? html`<strong>(fails)</strong>` : ''}
    </li>`
  })
  return html`<section>
    <h2>Background jobs</h2>
    <p>
      <em>Run now</em> is a run of the schedule, unlike <em>Spustit teď</em> in Settings, which
      records who asked. <em>Days later</em> moves only what the job works with: a meeting whose
      voting ends in five days is reminded of it four days later, the rest of the app stays in the
      present. Two failures in a row put the banner over the administrators' screens.
    </p>
    <ul>
      ${rows}
    </ul>
  </section>`
}

/** Does what the form of `jobsSection` at that path asks; `false` for a path or job it has not. */
export async function changeJobs(
  pathname: string,
  request: Request,
  failures: FakeJobFailures,
  run: (job: JobKey, workAt: Temporal.Instant) => Promise<void>,
): Promise<boolean> {
  let form = await request.formData()
  let value = form.get('job')
  let job = jobByKey(typeof value === 'string' ? value : undefined)
  if (job === null) return false
  if (pathname === `${CONTROLS_PATH}/jobs/run`) {
    await run(job.key, now().add({ hours: 24 * (Number(form.get('days')) || 0) }))
    return true
  }
  if (pathname !== `${CONTROLS_PATH}/jobs/fail`) return false
  if (!failures.delete(job.key)) failures.add(job.key)
  return true
}
