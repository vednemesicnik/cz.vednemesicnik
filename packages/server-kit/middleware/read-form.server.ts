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

/**
 * The submitted form of an app that takes no uploads, read up to `maxTotalSize` bytes. A body that
 * will not parse reads as an empty form; one over a limit, which the parser throws even then, is
 * answered 413 before anything else reads it.
 *
 * @param options.maxTotalSize The app's largest form: up to 12 bytes a character once URL-encoded.
 */
export function readForm({ maxTotalSize }: { maxTotalSize: number }): ReturnType<typeof formData> {
  let read = formData({ maxTotalSize, suppressErrors: true })
  return async (context, next) => {
    try {
      return await read(context, next)
    } catch (error) {
      if (isLimitError(error)) return new Response('Payload Too Large', { status: 413 })
      throw error
    }
  }
}
