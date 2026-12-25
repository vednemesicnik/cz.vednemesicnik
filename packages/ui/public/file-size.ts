import { NBSP } from './typography.ts'

const MEGABYTE = 1024 * 1024

function megabytes(count: number): string {
  return `${count.toFixed(1).replace('.', ',')}${NBSP}MB`
}

/** `3,2 MB`: a file's size beside its name. */
export function fileSize(bytes: number): string {
  return megabytes(Math.max(bytes / MEGABYTE, 0.1))
}

/**
 * Why a file over the limit was refused. The size is rounded up, so a file just over never reads
 * as one that fits.
 */
export function tooLargeFileText(bytes: number, limit: number): string {
  let size = megabytes(Math.ceil((bytes / MEGABYTE) * 10) / 10)
  return `Nahrajte soubor o${NBSP}velikosti nejvýš ${limit / MEGABYTE}${NBSP}MB. Vybraný soubor má ${size}.`
}
