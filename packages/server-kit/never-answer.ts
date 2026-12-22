/**
 * A response that comes only as the caller giving up, for the fakes and the suites of an app that
 * calls another. The timer stands for the open connection: the limit of `AbortSignal.timeout`
 * alone would not keep the process running.
 */
export function neverAnswer(signal?: AbortSignal | null): Promise<never> {
  return new Promise((_resolve, reject) => {
    let connection = setInterval(() => {}, 1000)
    signal?.addEventListener('abort', () => {
      clearInterval(connection)
      reject(signal.reason)
    })
  })
}
