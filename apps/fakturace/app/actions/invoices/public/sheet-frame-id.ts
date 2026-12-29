/**
 * The `id` on the sheet's `<iframe>`, and the seam between the two halves of printing.
 *
 * `../sheet-frame.tsx` renders the frame on the server; `print-sheet-button.tsx` beside this is
 * a client entry that has to find that frame in order to call `print()` on its window. They sit
 * on opposite sides of the hydration boundary, and a client entry's props are serializable data
 * rather than element references, so a shared name is what connects them.
 *
 * A constant a controller and an island both read has to be in `public/`, on the island's side
 * of `app/assets.ts`'s boundary. The server may reach in; the browser may not reach out.
 */
export const SHEET_FRAME_ID = 'invoice-sheet'
