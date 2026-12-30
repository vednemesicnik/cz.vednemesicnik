import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { ActionMenuGroup } from '../../public/action-menu-group/component.tsx'
import { ActionMenu, type ActionMenuItem } from '../../public/action-menu/component.tsx'
import { Button } from '../../public/button/component.tsx'
import { DetailHeaderAbout } from '../../public/detail-header-about/component.tsx'
import { DetailHeaderActions } from '../../public/detail-header-actions/component.tsx'
import { DetailHeaderFacts } from '../../public/detail-header-facts/component.tsx'
import { DetailHeaderNote } from '../../public/detail-header-note/component.tsx'
import { DetailHeader } from '../../public/detail-header/component.tsx'
import { PageTitle } from '../../public/page-title/component.tsx'
import { StatusTag } from '../../public/status-tag/component.tsx'

const stack = css({ display: 'grid', gap: '28px', gridTemplateColumns: 'minmax(0, 1fr)' })

const items: ActionMenuItem[] = [
  { copyText: 'https://external.test/20260014', label: 'Kopírovat odkaz' },
  { href: '/', isSameTab: true, label: 'Upravit interní poznámku…' },
  { isSeparator: true },
  { href: '/', isSameTab: true, label: 'Stornovat…', tone: 'danger' },
]

/** The header of a record in the shapes the apps have for it. */
export function DetailHeaders(_handle: Handle) {
  return () => (
    <div mix={stack}>
      <DetailHeader>
        <DetailHeaderAbout>
          <PageTitle>Faktura 20260014</PageTitle>
          <StatusTag tone="running">Odeslaná</StatusTag>
          <DetailHeaderFacts>Nadace Světlo · odesláno 12. 7. 2026</DetailHeaderFacts>
        </DetailHeaderAbout>
        <DetailHeaderActions>
          <Button>Označit jako zaplacenou…</Button>
          <ActionMenuGroup>
            <Button variant="outline">Náhled</Button>
            <ActionMenu
              items={items}
              label="Další akce u faktury 20260014"
              opensFrom="group"
              size="md"
            />
          </ActionMenuGroup>
        </DetailHeaderActions>
      </DetailHeader>
      <DetailHeader>
        <DetailHeaderAbout>
          <PageTitle>Redakční rada · prosinec</PageTitle>
          <StatusTag detail="do pátku 27. listopadu včetně" tone="running">
            Hlasuje se
          </StatusTag>
          <DetailHeaderFacts>Organizujete vy · Klubovna spolku · 1,5 hodiny</DetailHeaderFacts>
        </DetailHeaderAbout>
        <DetailHeaderActions>
          <ActionMenu items={items} label="Další akce schůzky" size="md" />
        </DetailHeaderActions>
      </DetailHeader>
      <DetailHeader>
        <DetailHeaderAbout>
          <PageTitle>
            Připravit stánek na Den otevřených dveří fakulty: banner, letáky a rozpis služeb
          </PageTitle>
          <StatusTag detail="od 20. listopadu" tone="running">
            Rozpracováno
          </StatusTag>
        </DetailHeaderAbout>
        <DetailHeaderActions>
          <Button>Hotovo</Button>
          <Button variant="outline">Do sloupce K řešení</Button>
          <Button variant="outline">Přestat</Button>
          <ActionMenuGroup>
            <Button variant="outline">Upravit</Button>
            <ActionMenu items={items} label="Další akce úkolu" opensFrom="group" size="md" />
          </ActionMenuGroup>
        </DetailHeaderActions>
      </DetailHeader>
      <DetailHeader>
        <DetailHeaderAbout>
          <PageTitle>Nová faktura</PageTitle>
          <DetailHeaderFacts role="status" />
        </DetailHeaderAbout>
        <DetailHeaderActions>
          <Button>Vystavit…</Button>
          <Button variant="outline">Náhled</Button>
        </DetailHeaderActions>
      </DetailHeader>
      <DetailHeader>
        <DetailHeaderAbout>
          <PageTitle>Nová faktura</PageTitle>
          <DetailHeaderFacts isError role="status">
            Neuložilo se. Uložená verze je ze 14:22.
          </DetailHeaderFacts>
        </DetailHeaderAbout>
      </DetailHeader>
      <DetailHeader>
        <DetailHeaderAbout>
          <PageTitle>Rozhovor s děkankou</PageTitle>
          <StatusTag tone="done-outline">Schváleno</StatusTag>
        </DetailHeaderAbout>
        <DetailHeaderActions>
          <DetailHeaderNote>Publikovat může Koordinátor.</DetailHeaderNote>
        </DetailHeaderActions>
      </DetailHeader>
    </div>
  )
}
