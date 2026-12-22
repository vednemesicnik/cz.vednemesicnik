import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'
import { Avatar } from '@vednemesicnik/ui/public/avatar/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { Chip } from '@vednemesicnik/ui/public/chip/component.tsx'
import { ChipInput } from '@vednemesicnik/ui/public/chip-input/component.tsx'
import { ChipInputBox } from '@vednemesicnik/ui/public/chip-input-box/component.tsx'
import { ChipInputEmpty } from '@vednemesicnik/ui/public/chip-input-empty/component.tsx'
import { ChipInputListbox } from '@vednemesicnik/ui/public/chip-input-listbox/component.tsx'
import { ChipInputOption } from '@vednemesicnik/ui/public/chip-input-option/component.tsx'
import { ChipInputText } from '@vednemesicnik/ui/public/chip-input-text/component.tsx'
import { ChipNote } from '@vednemesicnik/ui/public/chip-note/component.tsx'
import { ChipRemove } from '@vednemesicnik/ui/public/chip-remove/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { isEmailShaped } from '@vednemesicnik/ui/public/email-shape.ts'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldOptional } from '@vednemesicnik/ui/public/field-optional/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  accountsText,
  type ChosenPerson,
  DIRECTORY_DOWN_MESSAGE,
  everyoneChosen,
  everyoneInvited,
  groupChipText,
  groupMembersText,
  INVITED_NOTE,
  type InvitedPerson,
  type InviteeChoice,
  invitedCountText,
  isOnDomainOf,
  INVITEE_FIELDS,
  type MembersAnswer,
  MIN_QUERY,
  normalizeAddress,
  PREVIEW_UNKNOWN,
  previewText,
  type SuggestedGroup,
  type SuggestionsAnswer,
} from '../../../domain/public/invitees.ts'
import { type InvitedPeople, tellInvited } from './invited-people.ts'
import { PeopleBox } from './people-box.tsx'
import { type ListedPerson, PeopleList } from './people-list.tsx'

/** Which meeting the picker invites to, which decides what stands under its field. */
export type PickerMeeting =
  /** _Nová schůzka_ (`12a`): the organiser is invited anyway and counted. */
  | {
      kind: 'new'
      /** The open link's box, which makes the field optional for a screen reader (`17a`). */
      openLinkName: string
      organiser: InvitedPerson
    }
  /** _Pozvat další_ (`14l`): whom it invites already, and the e-mails left for today. */
  | { invited: InvitedPerson[]; kind: 'running'; remainingEmails: number }

export type InviteePickerProps = {
  /** Who is invited so far: the chips the form is drawn with. */
  choices: InviteeChoice[]
  /** The directory endpoint, which `?q=` searches and `?group=` lists. */
  directoryHref: string
  /** Without the `@`. */
  domain: string
  error?: string
  /** A refused form's first error is this field's: the text box takes focus when the page loads. */
  hasFocus?: boolean
  meeting: PickerMeeting
  /** What was typed and not yet a chip. */
  typed: string
}

/**
 * The text box's id, which a refused form focuses when its error is the first, and which the open
 * link's box makes optional for a screen reader.
 */
export const INVITEES_FIELD_ID = 'invitees'

const HINT = tied`Pozvánka je pro členy skupiny v okamžiku pozvání. Kdo se přidá později, pozvánku nedostane.`

/** How long typing rests before the directory is asked. */
const SEARCH_DELAY_MS = 200

type Option =
  | { group: SuggestedGroup; kind: 'group' }
  | { kind: 'person'; person: InvitedPerson }
  | { email: string; kind: 'create' }

const pickerStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

const optionNameStyle = css({ display: 'block' })

/* `12b`: a person's suggestion has their avatar beside the name and address; a group's has none. */
const personOptionStyle = css({
  alignItems: 'center',
  display: 'grid',
  gap: '8px',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
})

const optionMetaStyle = css({
  color: 'var(--text-secondary)',
  display: 'block',
  fontSize: 'var(--font-size-xs)',
})

/* `9 pozvaných včetně vás` and _Zobrazit_ on one line, aligned to the text's baseline. */
const countStyle = css({
  alignItems: 'baseline',
  color: 'var(--text-secondary)',
  display: 'flex',
  flexWrap: 'wrap',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  gap: '8px',
  margin: 0,
})

const accountsStyle = css({
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  margin: 0,
})

/**
 * _Lidé a skupiny_ (`12a`, `12b`): the chips of who is invited, a text box that suggests people on
 * the domain and the groups on the allow-list from the directory, and a typed address invited as
 * it is. Under it the count with the organiser, and the list behind _Zobrazit_; for a meeting that
 * runs already (`14l`), whom the invitation goes to. Whoever is invited may be chosen there and is
 * marked: left out of the suggestions they would look missing from the directory.
 *
 * Every chip is a hidden field, `invitee` for a person and `group` for a group, which the server
 * expands once, at saving. Before the runtime the text box is an ordinary field whose addresses,
 * split at commas or spaces, the server reads the same way.
 */
export const InviteePicker = clientEntry(
  import.meta.url,
  function InviteePicker(handle: Handle<InviteePickerProps>) {
    let choices: InviteeChoice[] = [...handle.props.choices]
    let text = handle.props.typed
    let found: SuggestionsAnswer | null = null
    let isOpen = false
    let activeIndex: number | null = null
    let isDirectoryDown = false
    /* The groups whose members are being asked for; meanwhile the count stays as it last was. */
    let loading = new Set<string>()
    let lastKnown: ChosenPerson[] = everyone()
    let isExpanded = false
    let searchTimer: ReturnType<typeof setTimeout> | undefined
    let searchAbort: AbortController | null = null
    let form: HTMLFormElement | null = null
    handle.signal.addEventListener('abort', cancelSearch)

    /** Everybody the choices bring, with a new meeting's organiser. */
    function everyone(): ChosenPerson[] {
      let { meeting } = handle.props
      return meeting.kind === 'new'
        ? everyoneInvited(meeting.organiser, choices)
        : everyoneChosen(choices)
    }

    /** Somebody the running meeting invites already. */
    function invitedAt(email: string): InvitedPerson | undefined {
      let { meeting } = handle.props
      if (meeting.kind === 'new') return undefined
      return meeting.invited.find((person) => person.email === email)
    }

    function isChosen(email: string): boolean {
      let { meeting } = handle.props
      return (
        (meeting.kind === 'new' && email === meeting.organiser.email) ||
        choices.some((choice) => choice.email === email)
      )
    }

    /** A typed address as a chip, by its name where the meeting knows it. */
    function typedPerson(email: string): InviteeChoice {
      return { email, kind: 'person', name: invitedAt(email)?.name ?? null }
    }

    function options(): Option[] {
      let list: Option[] = []
      if (found?.status === 'ok') {
        for (let group of found.groups) {
          if (!isChosen(group.email)) list.push({ group, kind: 'group' })
        }
        for (let person of found.people) {
          if (!isChosen(person.email)) list.push({ kind: 'person', person })
        }
      }
      let typed = normalizeAddress(text)
      let isFound = list.some((option) => option.kind !== 'create' && emailOf(option) === typed)
      if (isEmailShaped(typed) && !isChosen(typed) && !isFound) {
        let person = invitedAt(typed)
        list.push(
          person === undefined ? { email: typed, kind: 'create' } : { kind: 'person', person },
        )
      }
      return list
    }

    function emailOf(option: Option): string {
      if (option.kind === 'group') return option.group.email
      if (option.kind === 'person') return option.person.email
      return option.email
    }

    function cancelSearch(): void {
      clearTimeout(searchTimer)
      searchAbort?.abort()
    }

    /** Closes the list for good: an answer still on its way would open it again. */
    function close(): void {
      cancelSearch()
      isOpen = false
      activeIndex = null
    }

    async function loadMembers(group: string): Promise<void> {
      loading.add(group)
      let url = new URL(handle.props.directoryHref, window.location.href)
      url.searchParams.set('group', group)
      try {
        let response = await fetch(url, { signal: handle.signal })
        let answer = (await response.json()) as MembersAnswer
        if (answer.status === 'unavailable') isDirectoryDown = true
        if (answer.status !== 'ok') return
        choices = choices.map((choice) =>
          choice.kind === 'group' && choice.email === group
            ? { ...choice, members: answer.members, name: answer.name ?? choice.name }
            : choice,
        )
        handle.update()
      } catch {
        /* The count waits for the server, which expands the group at saving anyway. */
      } finally {
        loading.delete(group)
        handle.update()
      }
    }

    function choose(option: Option): void {
      if (option.kind === 'group') {
        choices = [
          ...choices,
          { email: option.group.email, kind: 'group', members: null, name: option.group.name },
        ]
        void loadMembers(option.group.email)
      } else if (option.kind === 'person') {
        choices = [...choices, { ...option.person, kind: 'person' }]
      } else {
        choices = [...choices, typedPerson(option.email)]
      }
      text = ''
      found = null
      close()
      handle.update()
    }

    function remove(email: string): void {
      choices = choices.filter((choice) => choice.email !== email)
      handle.update()
      /* The cross that had focus is gone: typing goes on where the next chip would be added. */
      handle.queueTask(() => document.getElementById(INVITEES_FIELD_ID)?.focus())
    }

    function search(query: string): void {
      cancelSearch()
      if (query.trim().length < MIN_QUERY) {
        found = null
        isOpen = options().length > 0
        activeIndex = null
        handle.update()
        return
      }
      searchTimer = setTimeout(async () => {
        let abort = new AbortController()
        searchAbort = abort
        let url = new URL(handle.props.directoryHref, window.location.href)
        url.searchParams.set('q', query.trim())
        try {
          let response = await fetch(url, { signal: abort.signal })
          let answer = (await response.json()) as SuggestionsAnswer
          if (abort.signal.aborted) return
          found = answer
          isDirectoryDown = answer.status === 'unavailable'
        } catch {
          if (abort.signal.aborted) return
          found = { status: 'unavailable' }
          isDirectoryDown = true
        }
        /* Without an answer the list says nothing about the directory: only a typed address shows. */
        isOpen = found.status === 'ok' || options().length > 0
        activeIndex = null
        handle.update()
      }, SEARCH_DELAY_MS)
    }

    /**
     * Text with a separator in it, pasted or typed: each address before the last separator becomes
     * a chip, and what follows it stays in the box. Anything that is not an address stays too.
     */
    function takeFinishedAddresses(value: string): string {
      let parts = value.split(/[\s,;]+/)
      if (parts.length < 2) return value
      let unfinished = parts.pop() ?? ''
      let kept: string[] = []
      for (let part of parts) {
        let typed = normalizeAddress(part)
        if (typed === '') continue
        if (!isEmailShaped(typed)) kept.push(part)
        else if (!isChosen(typed)) choices = [...choices, typedPerson(typed)]
      }
      return [...kept, unfinished].join(' ')
    }

    function onKeydown(event: KeyboardEvent): void {
      let list = options()
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (list.length === 0) return
        event.preventDefault()
        isOpen = true
        let step = event.key === 'ArrowDown' ? 1 : -1
        activeIndex =
          activeIndex === null
            ? step === 1
              ? 0
              : list.length - 1
            : (activeIndex + step + list.length) % list.length
        handle.update()
        return
      }
      if (event.key === 'Escape') {
        if (isOpen) event.preventDefault()
        close()
        handle.update()
        return
      }
      if (event.key === 'Enter' || event.key === ',') {
        let active = activeIndex === null ? undefined : list[activeIndex]
        let typed = normalizeAddress(text)
        if (isOpen && active !== undefined) {
          event.preventDefault()
          choose(active)
        } else if (isEmailShaped(typed)) {
          event.preventDefault()
          if (isChosen(typed)) {
            text = ''
            found = null
            close()
            handle.update()
          } else {
            choose({ email: typed, kind: 'create' })
          }
        } else if (event.key === 'Enter' && text.trim() !== '') {
          /* Unfinished text never sends the form by accident. */
          event.preventDefault()
        }
      }
    }

    /**
     * Whom the invitation goes to (`14l`): the new ones first, then those it skips. `chosen` is
     * `null` when a group could not be listed, and the server decides.
     */
    function runningPreview(
      meeting: Extract<PickerMeeting, { kind: 'running' }>,
      chosen: ChosenPerson[] | null,
    ): { note?: string; people?: ListedPerson[]; title: string } {
      if (chosen === null) return { title: PREVIEW_UNKNOWN }
      let fresh = chosen.filter((person) => invitedAt(person.email) === undefined)
      let already = chosen.filter((person) => invitedAt(person.email) !== undefined)
      let groupName = (email: string | null) =>
        choices.find((choice) => choice.email === email)?.name ?? email ?? undefined
      let { note, title } = previewText({
        already: already.length,
        fresh: fresh.length,
        groups: choices.filter((choice) => choice.kind === 'group').length,
        invited: meeting.invited.length,
        remainingEmails: meeting.remainingEmails,
      })
      return {
        note: note === undefined ? undefined : tied`${note}`,
        people:
          chosen.length === 0
            ? undefined
            : [
                ...fresh.map(({ email, name, viaGroup }) => ({
                  email,
                  name,
                  note: groupName(viaGroup),
                })),
                ...already.map(({ email, name }) => ({
                  email,
                  name: name ?? invitedAt(email)?.name ?? null,
                  note: INVITED_NOTE,
                })),
              ],
        title: tied`${title}`,
      }
    }

    return () => {
      let { domain, error, meeting } = handle.props
      let list = options()
      let invited = everyone()
      let isCountKnown = choices.every(
        (choice) => choice.kind === 'person' || choice.members !== null,
      )
      if (isCountKnown) lastKnown = invited
      /* While a group is being listed the line keeps its last count rather than leaving and
         coming back; a group that could not be listed hides it, as a count without it is untrue. */
      let isCountShown = isCountKnown || loading.size > 0
      let shown = isCountKnown ? invited : lastKnown
      let shownGuests = shown.filter((person) => !isOnDomainOf(person.email, domain)).length
      /* The first group's box waits for its members: before them nothing about it is known. */
      let isFirstLoading = !isCountKnown && isCountShown && shown.length === 0
      if (meeting.kind === 'new') {
        let status: InvitedPeople['status'] = isCountKnown
          ? 'known'
          : isCountShown
            ? 'loading'
            : 'unlisted'
        handle.queueTask(() => {
          if (form !== null) tellInvited(form, { people: shown, status })
        })
      }
      let preview =
        meeting.kind === 'new' || choices.length === 0 || isFirstLoading
          ? null
          : runningPreview(meeting, isCountShown ? shown : null)

      return (
        <div mix={pickerStyle}>
          {isDirectoryDown ? (
            <Callout tone="warning">{tied`${DIRECTORY_DOWN_MESSAGE}`}</Callout>
          ) : null}
          <Field error={error} hint={HINT} id={INVITEES_FIELD_ID} isRequired>
            <FieldLabel>
              Lidé a skupiny
              {/* Shown in place of the asterisk only while the form's open link makes the field
                  optional (`17a`), by the form's CSS. */}
              {meeting.kind === 'new' ? (
                <span data-invitees-optional="">
                  {' '}
                  <FieldOptional />
                </span>
              ) : null}
            </FieldLabel>
            <ChipInput activeIndex={activeIndex} isOpen={isOpen}>
              <ChipInputBox>
                {choices.map((choice) => {
                  let name = choice.name ?? choice.email
                  return (
                    <Chip key={choice.email} title={choice.email}>
                      {name}
                      {choice.kind === 'group' && choice.members !== null ? (
                        <ChipNote>
                          {groupChipText(
                            choice.members.length,
                            choice.members.filter(
                              (member) => invitedAt(normalizeAddress(member.email)) !== undefined,
                            ).length,
                          )}
                        </ChipNote>
                      ) : null}
                      {choice.kind === 'person' && invitedAt(choice.email) !== undefined ? (
                        <ChipNote>{INVITED_NOTE}</ChipNote>
                      ) : null}
                      <input
                        name={
                          choice.kind === 'group' ? INVITEE_FIELDS.group : INVITEE_FIELDS.invitee
                        }
                        type="hidden"
                        value={choice.email}
                      />
                      <ChipRemove
                        label={
                          choice.name === null
                            ? `Odebrat ${choice.email}`
                            : `Odebrat položku ${choice.name}`
                        }
                        mix={on('click', () => remove(choice.email))}
                      />
                    </Chip>
                  )
                })}
                <ChipInputText
                  mix={[
                    /* The open link's box sets this as it changes; a refused form that comes back
                       with it checked has it set here too, whichever island wakes up last. */
                    ref((node) => {
                      let { meeting } = handle.props
                      form = (node as HTMLInputElement).form
                      if (meeting.kind !== 'new') return
                      let box = form?.elements.namedItem(meeting.openLinkName)
                      if (box instanceof HTMLInputElement && box.checked) {
                        node.setAttribute('aria-required', 'false')
                      }
                    }),
                    on('input', (event) => {
                      let rest = takeFinishedAddresses(event.currentTarget.value)
                      event.currentTarget.value = rest
                      text = rest
                      /* Before the search answers: the box is drawn from `text`, and a key pressed
                         meanwhile would edit what was drawn last. */
                      handle.update()
                      search(text)
                    }),
                    on('keydown', (event) => onKeydown(event)),
                    on('blur', () => {
                      close()
                      handle.update()
                    }),
                  ]}
                  autofocus={handle.props.hasFocus === true ? true : undefined}
                  name={INVITEE_FIELDS.typed}
                  placeholder={choices.length === 0 ? 'Jméno, skupina nebo e-mail' : undefined}
                  value={text}
                />
              </ChipInputBox>
              <ChipInputListbox aria-label="Návrhy">
                {list.length === 0 ? (
                  <ChipInputEmpty>{tied`Žádná shoda v adresáři.`}</ChipInputEmpty>
                ) : (
                  list.map((option, index) => (
                    <ChipInputOption
                      index={index}
                      isCreate={option.kind === 'create'}
                      mix={[
                        /* Keeps focus in the text box, so choosing does not close the list first. */
                        on('mousedown', (event) => event.preventDefault()),
                        on('click', () => choose(option)),
                      ]}
                    >
                      {option.kind === 'create' ? (
                        `Pozvat ${option.email}`
                      ) : option.kind === 'group' ? (
                        <>
                          <span mix={optionNameStyle}>
                            {option.group.name ?? <EmailAddress email={option.group.email} />}
                          </span>
                          <span mix={optionMetaStyle}>
                            <EmailAddress email={option.group.email} />
                            {` · ${groupMembersText(option.group.memberCount)}`}
                          </span>
                        </>
                      ) : (
                        <span mix={personOptionStyle}>
                          <Avatar name={option.person.name ?? option.person.email} size={24} />
                          <span>
                            <span mix={optionNameStyle}>
                              {option.person.name ?? <EmailAddress email={option.person.email} />}
                            </span>
                            <span mix={optionMetaStyle}>
                              <EmailAddress email={option.person.email} />
                              {invitedAt(option.person.email) === undefined
                                ? null
                                : ` · ${INVITED_NOTE}`}
                            </span>
                          </span>
                        </span>
                      )}
                    </ChipInputOption>
                  ))
                )}
              </ChipInputListbox>
            </ChipInput>
          </Field>
          {meeting.kind === 'running' ? (
            <>
              {preview === null ? null : (
                <PeopleBox domain={domain} listLabel="vybrané" {...preview} />
              )}
              {/* In the page from the start, or a screen reader skips the first message. */}
              <span class="vdm-sr-only" role="status">
                {preview === null ? '' : [preview.title, preview.note].filter(Boolean).join('. ')}
              </span>
            </>
          ) : isCountShown ? (
            <>
              <p mix={countStyle}>
                <span>{invitedCountText(shown.length)}</span>
                <Button
                  aria-expanded={isExpanded ? 'true' : 'false'}
                  mix={on('click', () => {
                    isExpanded = !isExpanded
                    handle.update()
                  })}
                  size="sm"
                  tone="primary"
                  variant="ghost"
                >
                  {isExpanded ? 'Skrýt' : 'Zobrazit'}
                </Button>
              </p>
              {isExpanded ? <PeopleList domain={domain} people={shown} /> : null}
              {shown.length > 1 ? (
                <p mix={accountsStyle}>
                  {tied`${accountsText(shown.length - shownGuests, shownGuests)}`}
                </p>
              ) : null}
            </>
          ) : null}
        </div>
      )
    }
  },
)
