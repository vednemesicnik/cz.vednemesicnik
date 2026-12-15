/**
 * A form posted as a scanner posts it: one multipart field whose bytes are not UTF-8, which the
 * form-data parser refuses to decode.
 *
 * @param url Where the form is posted.
 * @returns The request.
 */
export function garbledForm(url: string): Request {
  let boundary = 'fake-boundary'
  let body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="field"\r\n\r\n`),
    Buffer.from([0xff, 0xfe, 0xfd]),
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ])
  return new Request(url, {
    body,
    headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` },
    method: 'POST',
  })
}
