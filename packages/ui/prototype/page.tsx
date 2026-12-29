import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { Document, type DocumentAssets } from '../document/component.tsx'
import { ActionMenu } from '../public/action-menu/component.tsx'
import { Button } from '../public/button/component.tsx'
import { FieldLabel } from '../public/field-label/component.tsx'
import { FieldTextarea } from '../public/field-textarea/component.tsx'
import { Field } from '../public/field/component.tsx'
import { Metric } from '../public/metric/component.tsx'
import { MetricLabel } from '../public/metric-label/component.tsx'
import { MetricMeta } from '../public/metric-meta/component.tsx'
import { MetricValue } from '../public/metric-value/component.tsx'
import { Metrics } from '../public/metrics/component.tsx'
import { PageTitle } from '../public/page-title/component.tsx'
import { PopoverActions } from '../public/popover-actions/component.tsx'
import { PopoverClose } from '../public/popover-close/component.tsx'
import { PopoverPanel } from '../public/popover-panel/component.tsx'
import { PopoverTitle } from '../public/popover-title/component.tsx'
import { PopoverTrigger } from '../public/popover-trigger/component.tsx'
import { Popover } from '../public/popover/component.tsx'
import { SelectionBarClear } from '../public/selection-bar-clear/component.tsx'
import { SelectionBarCount } from '../public/selection-bar-count/component.tsx'
import { SelectionBarSeparator } from '../public/selection-bar-separator/component.tsx'
import { SelectionBarSum } from '../public/selection-bar-sum/component.tsx'
import { SelectionBar } from '../public/selection-bar/component.tsx'
import { SelectionCheck } from '../public/selection-check/component.tsx'
import { SelectionFilters } from '../public/selection-filters/component.tsx'
import { SelectionStatus } from '../public/selection-status/component.tsx'
import { Selection } from '../public/selection/component.tsx'
import { SplitButton } from '../public/split-button/component.tsx'
import { PostEcho } from './public/post-echo.tsx'
import { RollingNumberDemo } from './public/rolling-number-demo.tsx'

const VARIANTS = [
  { label: 'Vystavit a odeslat', value: 'send' },
  { label: 'Vystavit a stáhnout PDF', value: 'download' },
  { label: 'Vystavit a předat osobně', value: 'hand' },
  { isSeparator: true as const },
  { label: 'Jen vystavit', note: '— zůstane K odeslání', value: 'issue' },
]
const box = css({
  display: 'grid',
  gap: '28px',
  margin: '0 auto',
  maxWidth: '1000px',
  padding: '24px 16px 500px',
})
const row = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
  minHeight: '42px',
})
const end = css({ display: 'flex', gap: '12px', justifyContent: 'flex-end' })

function NotePanel(_handle: Handle) {
  return () => (
    <PopoverPanel>
      <PopoverTitle>Interní poznámka</PopoverTitle>
      <Field>
        <FieldLabel>Odběratel ji nevidí</FieldLabel>
        <FieldTextarea autofocus defaultValue="Volat, platí až po komisi 5. 8." name="note" />
      </Field>
      <PopoverActions>
        <PopoverClose>Hotovo</PopoverClose>
      </PopoverActions>
    </PopoverPanel>
  )
}

/** The page of what no app draws yet. */
export function PrototypePage(handle: Handle<{ assets: DocumentAssets }>) {
  return () => (
    <Document appName="Prototyp" assets={handle.props.assets} title="Controls">
      <main mix={box}>
        <PageTitle>Prvky na zkoušku</PageTitle>
        <Metrics>
          <Metric>
            <MetricLabel>Nezaplaceno</MetricLabel>
            <MetricValue>116 400,00 Kč</MetricValue>
            <MetricMeta>3 faktury</MetricMeta>
          </Metric>
          <Metric>
            <MetricLabel>Zaplaceno v červenci</MetricLabel>
            <MetricValue>45 000,00 Kč</MetricValue>
            <MetricMeta>1 faktura</MetricMeta>
          </Metric>
        </Metrics>
        <form action="/" method="get" mix={end}>
          <SplitButton
            menuLabel="Jiný způsob vystavení"
            name="act"
            remember={{ label: 'Zapamatovat u odběratele', name: 'remember', value: '1' }}
            variants={VARIANTS}
          />
        </form>
        <form action="/" method="get">
          <SplitButton
            menuLabel="Jiný způsob odeslání"
            name="act"
            size="sm"
            variant="outline"
            variants={VARIANTS.slice(0, 2)}
          />
        </form>
        <div mix={row}>
          <Popover id="note-1">
            <PopoverTrigger>Upravit poznámku</PopoverTrigger>
            <NotePanel />
          </Popover>
          <Popover>
            <PopoverTrigger variant="ghost">Druhý panel</PopoverTrigger>
            <NotePanel />
          </Popover>
          <Popover id="note-2">
            <NotePanel />
          </Popover>
          <span mix={css({ marginLeft: 'auto' })}>
            <ActionMenu
              items={[
                { label: 'Upravit interní poznámku', popoverId: 'note-1' },
                { label: 'Poznámka jen z nabídky', popoverId: 'note-2' },
                { copyText: 'https://external.test', label: 'Kopírovat odkaz' },
              ]}
              label="Další akce"
            />
          </span>
        </div>
        <Selection>
          <form action="/" id="bulk" method="get">
            <SelectionFilters mix={row}>
              <Button size="sm" variant="outline">
                Všechny
              </Button>
              <Button size="sm" variant="outline">
                K odeslání
              </Button>
            </SelectionFilters>
            <SelectionBar>
              <SelectionBarCount>Vybrány 2 faktury</SelectionBarCount>
              <SelectionBarSum>116 400,00 Kč</SelectionBarSum>
              <SelectionBarSeparator />
              <Button name="intent" size="sm" type="submit" value="send" variant="outline">
                Odeslat
              </Button>
              <Button size="sm" variant="outline">
                Označit zaplacené…
              </Button>
              <Button size="sm" variant="outline">
                Stáhnout PDF
              </Button>
              <SelectionBarClear />
            </SelectionBar>
          </form>
          <SelectionStatus>Vybrány 2 faktury</SelectionStatus>
          <ul data-list="">
            {['20260014', '20260015', '20260016'].map((number) => (
              <li key={number} mix={row}>
                <SelectionCheck
                  form="bulk"
                  label={`Vybrat fakturu ${number}`}
                  name="selected"
                  value={number}
                />
                {number}
              </li>
            ))}
          </ul>
        </Selection>
        <PostEcho />
        <RollingNumberDemo />
      </main>
    </Document>
  )
}
