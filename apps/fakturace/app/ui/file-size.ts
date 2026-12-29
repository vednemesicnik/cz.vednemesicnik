/**
 * A file's size, in the unit somebody actually reads off a screen.
 *
 * One decimal past a megabyte is as much as anybody takes in, and the unit crosses at a
 * whole one so a small file does not read as "0,1 MB".
 *
 * **Never "0 kB".** A file that exists has a size, and rounding one down to nothing reads
 * as an empty archive — which is a different answer, and one the backup readout keeps
 * separate on purpose.
 */
export function formatFileSize(bytes: number): string {
  let mb = bytes / (1024 * 1024)
  if (mb >= 1) return `${mb.toLocaleString('cs-CZ', { maximumFractionDigits: 1 })} MB`
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('cs-CZ')} kB`
}
