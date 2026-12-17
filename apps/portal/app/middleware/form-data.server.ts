import {
  MaxFileSizeExceededError,
  MaxFilesExceededError,
  MaxHeaderSizeExceededError,
  MaxPartsExceededError,
  MaxTotalSizeExceededError,
} from 'remix/form-data-parser'
import { formData } from 'remix/middleware/form-data'

/* The largest form Portál reads: a guide of 40 000 characters, each up to 12 bytes once
   URL-encoded, with room to spare. Portál takes no uploads. */
const FORM_MAX_SIZE = 1024 * 1024

function isLimitError(error: unknown): boolean {
  return (
    error instanceof MaxFileSizeExceededError ||
    error instanceof MaxFilesExceededError ||
    error instanceof MaxHeaderSizeExceededError ||
    error instanceof MaxPartsExceededError ||
    error instanceof MaxTotalSizeExceededError
  )
}

/**
 * The submitted form, read up to `FORM_MAX_SIZE`. A body that will not parse reads as an empty
 * form; one over a limit, which the parser throws even then, is answered 413 before anything
 * else reads it.
 */
export function readForm(): ReturnType<typeof formData> {
  let read = formData({ maxTotalSize: FORM_MAX_SIZE, suppressErrors: true })
  return async (context, next) => {
    try {
      return await read(context, next)
    } catch (error) {
      if (isLimitError(error)) return new Response('Payload Too Large', { status: 413 })
      throw error
    }
  }
}
