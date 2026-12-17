import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutList } from '@vednemesicnik/ui/public/callout-list/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldTextarea } from '@vednemesicnik/ui/public/field-textarea/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { PreviewFrame } from '@vednemesicnik/ui/public/preview-frame/component.tsx'
import { RadioRow } from '@vednemesicnik/ui/public/radio-row/component.tsx'
import { RadioRowDetail } from '@vednemesicnik/ui/public/radio-row-detail/component.tsx'
import { RadioRowGroup } from '@vednemesicnik/ui/public/radio-row-group/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'

import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { GuideBody } from '../../ui/guide-body/component.tsx'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'
import { sharedPath } from './guide-access.ts'
import {
  BODY_MAX_LENGTH,
  type GuideErrors,
  type GuideValues,
  KEY_MAX_LENGTH,
  lengthOf,
  TITLE_MAX_LENGTH,
} from './guide-form.ts'
import {
  BODY_HINT,
  BODY_LABEL,
  bodyCount,
  CREATE_LABEL,
  CHANGED_MEANWHILE_TEXT,
  CHANGED_MEANWHILE_TITLE,
  EDIT_TITLE,
  errorSummaryTitle,
  GUIDES_TITLE,
  KEY_LABEL,
  KEY_LOCKED_HINT,
  keyHint,
  lastChangeLine,
  NEW_GUIDE_LABEL,
  PREVIEW_LABEL,
  PREVIEW_TITLE,
  SAVE_LABEL,
  SYNTAX_LINES,
  SYNTAX_SUMMARY,
  TITLE_LABEL,
  UNSAVED_SUMMARY,
  unshareWarning,
  VISIBILITY_LEGEND,
} from './guide-words.ts'

/** One choice of _Kdo ho uvidí_: a section the person may write, or shared. */
export type VisibilityOption = { detail: string; key: string; name: string }

/** The guide being edited, at the version the form carries, or `null` for a new one. */
export type EditedGuide = { isShared: boolean; key: string; title: string; version: number }

/** Somebody saved first (`13c`): who and when, and the person's text that was not saved. */
export type SavedMeanwhile = { time: string; unsaved: string; who: string }

export type GuideFormPageProps = {
  errors: GuideErrors
  guide: EditedGuide | null
  /** The app's host, which the key's hint shows the address under. */
  host: string
  options: readonly VisibilityOption[]
  person: SignedInPerson
  /** The body to preview under the form, after _Náhled_. */
  preview?: string
  savedMeanwhile?: SavedMeanwhile
  values: GuideValues
}

/* The fields in the order the form draws them, each with the id its summary links to. */
const FIELD_IDS = {
  title: 'guide-title',
  key: 'guide-key',
  body: 'guide-body',
  visibility: 'guide-visibility',
} as const

const FIELD_LABELS = {
  title: TITLE_LABEL,
  key: KEY_LABEL,
  body: BODY_LABEL,
  visibility: VISIBILITY_LEGEND,
} as const

const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '20px',
  maxInlineSize: 'var(--editor-main-width)',
  width: '100%',
})

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '680px' })

/* The body's hint with its count at the line's end; the count wraps under it on a phone. */
const bodyHintStyle = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0 12px',
  justifyContent: 'space-between',
})

const countStyle = css({ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' })

const textareaStyle = css({ minHeight: '20lh', resize: 'vertical' })

const syntaxStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  marginTop: '-12px',

  '& > summary': { color: 'var(--link-strong)', cursor: 'pointer', minHeight: '24px' },
  '& > ul': { listStyle: 'none', margin: '8px 0 0', padding: 0 },
  '& > ul > li + li': { marginTop: '4px' },
  /* A table's example stands on its three lines. */
  '& code': { whiteSpace: 'pre-wrap' },
})

const previewLabelStyle = css({
  color: 'var(--text-tertiary)',
  fontSize: '12px',
  fontWeight: 'var(--font-weight-semibold)',
  letterSpacing: '0.06em',
  margin: '0 0 12px',
  textTransform: 'uppercase',
})

const previewStyle = css({ margin: '4px' })

/* The warning of unsharing shows while a section is chosen for a guide that is shared now, read
   from the checked radio, so it needs no script and no _Náhled_. */
const visibilityStyle = css({
  '& [data-unshare-warning]': { display: 'none' },
  '&:has(input[name="visibility"]:not([value="shared"]):checked) [data-unshare-warning]': {
    display: 'block',
  },
})

const warningStyle = css({
  color: 'var(--state-problem-text)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  margin: '8px 0 0',
})

const lastChangeStyle = css({ margin: '0 0 4px' })

const unsavedStyle = css({
  marginTop: '8px',

  '& > summary': { cursor: 'pointer', fontWeight: 'var(--font-weight-semibold)' },
  '& > pre': {
    fontFamily: 'inherit',
    margin: '8px 0 0',
    maxHeight: '16lh',
    overflow: 'auto',
    userSelect: 'all',
    whiteSpace: 'pre-wrap',
  },
})

function ErrorSummary(handle: Handle<{ errors: GuideErrors }>) {
  return () => {
    let fields = (Object.keys(FIELD_IDS) as (keyof GuideErrors)[]).filter(
      (field) => handle.props.errors[field] !== undefined,
    )
    if (fields.length === 0) return null
    return (
      <Callout tone="error">
        <CalloutTitle>{errorSummaryTitle(fields.length)}</CalloutTitle>
        <CalloutList>
          {fields.map((field) => (
            <li>
              <a href={`#${FIELD_IDS[field]}`}>{FIELD_LABELS[field]}</a>
            </li>
          ))}
        </CalloutList>
      </Callout>
    )
  }
}

/**
 * The form of a guide (`13a`–`13c`, `13e`): its title, its key, set once and locked after, its
 * Markdown with the hint and the count, _Náhled_, which sends the form back drawn with the guide as
 * readers will see it and stores nothing, and _Kdo ho uvidí_. A refused form comes back with what
 * was typed, the summary on top and each error at its field; a save refused because somebody saved
 * first comes back with the guide as it is now and the person's own text to copy.
 */
export function GuideFormPage(handle: Handle<GuideFormPageProps>) {
  return () => {
    let { errors, guide, host, options, person, preview, savedMeanwhile, values } = handle.props
    let isNew = guide === null
    let title = isNew ? NEW_GUIDE_LABEL : EDIT_TITLE
    let action =
      guide === null ? routes.guides.create.href() : routes.guides.update.href({ key: guide.key })
    let refused = (Object.keys(FIELD_IDS) as (keyof GuideErrors)[]).find(
      (field) => errors[field] !== undefined,
    )
    let focus = (field: keyof GuideErrors) =>
      refused === field || (refused === undefined && field === 'title' && isNew) ? true : undefined
    /* Written by hand: `href()` would encode the `…` that stands for a key not chosen yet. */
    let keyAddress = `${host}${routes.guides.index.href()}/${values.key === '' ? '…' : values.key}`

    return (
      <Document title={title}>
        <Layout active="guides" person={person} title={title}>
          <div mix={columnStyle}>
            {guide === null ? (
              <ParentLink href={routes.guides.index.href()}>{GUIDES_TITLE}</ParentLink>
            ) : (
              <ParentLink href={routes.guides.show.href({ key: guide.key })}>
                {guide.title}
              </ParentLink>
            )}
            <PageTitle>{title}</PageTitle>
            {savedMeanwhile === undefined ? null : (
              <Callout tone="warning">
                <CalloutTitle>{CHANGED_MEANWHILE_TITLE}</CalloutTitle>
                <p mix={lastChangeStyle}>
                  {lastChangeLine(savedMeanwhile.who, savedMeanwhile.time)}
                </p>
                {CHANGED_MEANWHILE_TEXT}
                <details mix={unsavedStyle} open>
                  <summary>{UNSAVED_SUMMARY}</summary>
                  <pre>{savedMeanwhile.unsaved}</pre>
                </details>
              </Callout>
            )}
            <ErrorSummary errors={errors} />
            {/* A whole page (`data-rmx-document`): `autofocus` on a refused field only takes
                effect when a document loads. */}
            <form action={action} data-rmx-document method="post" mix={formStyle} noValidate>
              <CsrfField />
              {guide === null ? null : (
                <input name="version" type="hidden" value={String(guide.version)} />
              )}
              <RequiredLegend />
              <Field error={errors.title} id={FIELD_IDS.title} isRequired>
                <FieldLabel>{TITLE_LABEL}</FieldLabel>
                <FieldInput
                  autocomplete="off"
                  autofocus={focus('title')}
                  maxlength={TITLE_MAX_LENGTH}
                  name="title"
                  value={values.title}
                />
              </Field>
              {guide === null ? (
                <Field error={errors.key} hint={keyHint(keyAddress)} id={FIELD_IDS.key} isRequired>
                  <FieldLabel>{KEY_LABEL}</FieldLabel>
                  <FieldInput
                    autocapitalize="none"
                    autocomplete="off"
                    autocorrect="off"
                    autofocus={focus('key')}
                    data-code
                    maxlength={KEY_MAX_LENGTH}
                    name="key"
                    spellcheck={false}
                    value={values.key}
                  />
                </Field>
              ) : (
                <Field hint={KEY_LOCKED_HINT} id={FIELD_IDS.key}>
                  <FieldLabel>{KEY_LABEL}</FieldLabel>
                  <FieldInput data-code isLocked value={guide.key} />
                </Field>
              )}
              <Field
                error={errors.body}
                hint={
                  <span mix={bodyHintStyle}>
                    <span>{BODY_HINT}</span>
                    <span mix={countStyle}>
                      {bodyCount(lengthOf(values.body), BODY_MAX_LENGTH)}
                    </span>
                  </span>
                }
                id={FIELD_IDS.body}
                isRequired
              >
                <FieldLabel>{BODY_LABEL}</FieldLabel>
                <FieldTextarea
                  autofocus={focus('body')}
                  mix={textareaStyle}
                  name="body"
                  rows={20}
                  value={values.body}
                />
              </Field>
              <details mix={syntaxStyle}>
                <summary>{SYNTAX_SUMMARY}</summary>
                <ul>
                  {SYNTAX_LINES.map((line) => (
                    <li>
                      <code>{line}</code>
                    </li>
                  ))}
                </ul>
              </details>
              <div>
                <Button name="intent" size="sm" type="submit" value="preview" variant="outline">
                  {PREVIEW_LABEL}
                </Button>
              </div>
              {preview === undefined ? null : (
                <section aria-labelledby="guide-preview-title">
                  <p id="guide-preview-title" mix={previewLabelStyle}>
                    {PREVIEW_TITLE}
                  </p>
                  <PreviewFrame mix={previewStyle}>
                    <GuideBody body={preview} />
                  </PreviewFrame>
                </section>
              )}
              <div mix={visibilityStyle}>
                <FieldGroup error={errors.visibility} id={FIELD_IDS.visibility} isRequired>
                  <FieldGroupLegend>{VISIBILITY_LEGEND}</FieldGroupLegend>
                  <RadioRowGroup>
                    {options.map((option) => (
                      <RadioRow
                        autofocus={focus('visibility') === true && option === options[0]}
                        checked={option.key === values.visibility}
                        name="visibility"
                        value={option.key}
                      >
                        {option.name}
                        <RadioRowDetail>{option.detail}</RadioRowDetail>
                      </RadioRow>
                    ))}
                  </RadioRowGroup>
                </FieldGroup>
                {guide?.isShared === true ? (
                  <p data-unshare-warning="" mix={warningStyle}>
                    {unshareWarning(sharedPath(guide.key))}
                  </p>
                ) : null}
              </div>
              <Button isFullWidth name="intent" type="submit" value="save">
                {isNew ? CREATE_LABEL : SAVE_LABEL}
              </Button>
            </form>
          </div>
        </Layout>
      </Document>
    )
  }
}
