import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { roleLost } from '@vednemesicnik/server-kit/settings-change.server.ts'
import { redirect } from 'remix/response/redirect'

import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import type { Settings } from '../../domain/invoice.ts'
import type { Editor } from '../../middleware/auth.server.ts'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'

type SaveContext = Parameters<typeof flashToast>[0] & { auth: { identity: Editor } }

/**
 * Stores a change of Settings and goes back to `page`. The change is made on the settings as they
 * stand in the turn that writes them, so what a colleague saved meanwhile elsewhere stays.
 */
export async function saveSettings(
  context: SaveContext,
  page: string,
  change: (stored: Settings) => Settings,
): Promise<Response> {
  let repository = context.get(Repository) as InvoiceRepository
  let saved = await repository.changeSettings(context.auth.identity.email, change)
  if (saved === null) return roleLost(context, routes.invoices.index.href())

  flashToast(context, { message: 'Nastavení uloženo', tone: 'neutral' })
  return redirect(page, 303)
}
