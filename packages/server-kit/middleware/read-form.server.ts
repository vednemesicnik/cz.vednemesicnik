import {
  MaxFileSizeExceededError,
  MaxFilesExceededError,
  MaxHeaderSizeExceededError,
  MaxPartsExceededError,
  MaxTotalSizeExceededError,
} from 'remix/form-data-parser'
import { formData } from 'remix/middleware/form-data'

function isLimitError(error: unknown): boolean {
  return (
    error instanceof MaxFileSizeExceededError ||
    error instanceof MaxFilesExceededError ||
    error instanceof MaxHeaderSizeExceededError ||
    error instanceof MaxPartsExceededError ||
    error instanceof MaxTotalSizeExceededError
  )
}

/** What a form may carry; a limit left out is the parser's own. */
export type FormLimits = {
  maxFiles?: number
  /** The largest file, in bytes. */
  maxFileSize?: number
  /** The app's largest form: up to 12 bytes a character once URL-encoded. */
  maxTotalSize?: number
}

/**
 * The submitted form, read up to the app's limits. A body that will not parse reads as an empty
 * form; one over a limit, which the parser throws even then, is answered 413 before anything else
 * reads it.
 */
export function readForm(limits: FormLimits): ReturnType<typeof formData> {
  let read = formData({ ...limits, suppressErrors: true })
  return async (context, next) => {
    try {
      return await read(context, next)
    } catch (error) {
      if (isLimitError(error)) return new Response('Payload Too Large', { status: 413 })
      throw error
    }
  }
}
