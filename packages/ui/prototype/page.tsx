import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { Document, type DocumentAssets } from '../document/component.tsx'
import { ActionMenu } from '../public/action-menu/component.tsx'
import { Button } from '../public/button/component.tsx'
import { DialogActionsAside } from '../public/dialog-actions-aside/component.tsx'
import { DialogActionsPair } from '../public/dialog-actions-pair/component.tsx'
import { DialogActions } from '../public/dialog-actions/component.tsx'
import { FieldInput } from '../public/field-input/component.tsx'
import { FieldSelect } from '../public/field-select/component.tsx'
import { Field } from '../public/field/component.tsx'
import { Metric } from '../public/metric/component.tsx'
import { MetricLabel } from '../public/metric-label/component.tsx'
import { MetricMeta } from '../public/metric-meta/component.tsx'
import { MetricValue } from '../public/metric-value/component.tsx'
import { Metrics } from '../public/metrics/component.tsx'
import { PageTitle } from '../public/page-title/component.tsx'
import { RepeatedRowName } from '../public/repeated-row-name/component.tsx'
import { RepeatedRowRemove } from '../public/repeated-row-remove/component.tsx'
import { RepeatedRowWide } from '../public/repeated-row-wide/component.tsx'
import { RepeatedRow } from '../public/repeated-row/component.tsx'
import { RepeatedRowsColumns } from '../public/repeated-rows-columns/component.tsx'
import { RepeatedRowsGrid } from '../public/repeated-rows-grid/component.tsx'
import { RepeatedRows } from '../public/repeated-rows/component.tsx'
import { SelectionBarClear } from '../public/selection-bar-clear/component.tsx'
import { SelectionBarCount } from '../public/selection-bar-count/component.tsx'
import { SelectionBarSeparator } from '../public/selection-bar-separator/component.tsx'
import { SelectionBarSum } from '../public/selection-bar-sum/component.tsx'
import { SelectionBar } from '../public/selection-bar/component.tsx'
import { SelectionCheck } from '../public/selection-check/component.tsx'
import { SelectionFilters } from '../public/selection-filters/component.tsx'
import { SelectionStatus } from '../public/selection-status/component.tsx'
import { Selection } from '../public/selection/component.tsx'
import { DetailHeaders } from './public/detail-headers.tsx'
import { RollingNumberDemo } from './public/rolling-number-demo.tsx'

const box = css({
  display: 'grid',
  gap: '28px',
  margin: '0 auto',
  maxWidth: '1000px',
  padding: '24px 16px',
})
/* The form around the bar stays out of the grid of `Selection`. */
const contents = css({ display: 'contents' })
const row = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
  minHeight: '42px',
})

/** The page of what no app draws yet. */
export function PrototypePage(handle: Handle<{ assets: DocumentAssets }>) {
  return () => (
    <Document appName="Prototyp" assets={handle.props.assets} title="Controls">
      <main mix={box}>
        <PageTitle>Prvky na zkoušku</PageTitle>
        <DetailHeaders />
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
        <Selection>
          <form action="/" id="bulk" method="get" mix={contents}>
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
        <RepeatedRows isNamed>
          <RepeatedRowsGrid
            columns="minmax(0, 1fr) 104px 128px"
            narrowColumns="minmax(0, 1fr) minmax(0, 1fr)"
          >
            <RepeatedRowsColumns>
              <span>Popis</span>
              <span>MJ</span>
              <span>Cena za MJ</span>
            </RepeatedRowsColumns>
            {['Vedení grafické dílny', 'Příprava tiskovin'].map((description, index) => (
              <RepeatedRow key={description}>
                <RepeatedRowWide>
                  <Field>
                    <RepeatedRowName>Popis</RepeatedRowName>
                    <FieldInput
                      aria-label={`Popis ${index + 1}. položky`}
                      name="description"
                      value={description}
                    />
                  </Field>
                </RepeatedRowWide>
                <Field>
                  <RepeatedRowName>MJ</RepeatedRowName>
                  <FieldSelect aria-label={`MJ ${index + 1}. položky`} name="unit">
                    <option>hod</option>
                    <option>ks</option>
                  </FieldSelect>
                </Field>
                <Field>
                  <RepeatedRowName>Cena za MJ</RepeatedRowName>
                  <FieldInput
                    aria-label={`Cena za MJ ${index + 1}. položky`}
                    name="price"
                    value="650,00"
                  />
                </Field>
                <RepeatedRowRemove label={`Odebrat ${description}`} />
              </RepeatedRow>
            ))}
          </RepeatedRowsGrid>
        </RepeatedRows>
        <DialogActions>
          <DialogActionsAside>
            <Button size="sm" variant="ghost">
              Zahodit změny
            </Button>
          </DialogActionsAside>
          <DialogActionsPair>
            <Button size="sm" variant="ghost">
              Zpět
            </Button>
            <Button size="sm">Uložit změny</Button>
          </DialogActionsPair>
        </DialogActions>
        <div mix={row}>
          <ActionMenu
            items={[{ copyText: 'https://external.test/20260014', label: 'Kopírovat odkaz' }]}
            label="Další akce"
          />
        </div>
        <RollingNumberDemo />
      </main>
    </Document>
  )
}
