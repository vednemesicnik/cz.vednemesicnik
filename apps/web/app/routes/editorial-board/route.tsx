// noinspection JSUnusedGlobalSymbols
import { Divider } from '~/components/divider'
import { EditorialBoardInvitation } from '~/components/editorial-board-invitation'
import { Heading } from '~/components/heading'
import { Headline } from '~/components/headline'
import { HeadlineGroup } from '~/components/headline-group'
import { MailHyperlink } from '~/components/mail-hyperlink'
import { Page } from '~/components/page'
import { Paragraph } from '~/components/paragraph'
import { Subheadline } from '~/components/subheadline'
import styles from './_styles.module.css'
import type { Route } from './+types/route'

const EMAIL_ADDRESS = 'redakce@vednemesicnik.cz'

export default function RouteComponent({ loaderData }: Route.ComponentProps) {
  const { positions } = loaderData

  return (
    <Page>
      <HeadlineGroup>
        <Headline>Tak to je naše redakce</Headline>
        <Subheadline>Prosím, seznamte se. Je nás hodně.</Subheadline>
      </HeadlineGroup>

      {/* The headline stays centred on a phone, the content starts at the
          left (15b). */}
      <div className={styles.content}>
        {positions.length === 0 ? (
          <Paragraph>
            Seznam redakce se teď nepodařilo načíst. Zkuste to prosím později.
          </Paragraph>
        ) : (
          <div className={styles.board}>
            {positions.map((position) => (
              <section key={position.id}>
                <Heading className={styles.positionHeading} level={2}>
                  {position.label}
                </Heading>
                <Paragraph>{position.members.join(', ')}</Paragraph>
              </section>
            ))}
          </div>
        )}

        <Divider variant={'primary'} />

        <Paragraph>Máte nějaký nápad nebo nám chcete něco sdělit?</Paragraph>
        <Paragraph>
          Napište nám na{' '}
          <MailHyperlink address={EMAIL_ADDRESS}>{EMAIL_ADDRESS}</MailHyperlink>
          .
        </Paragraph>
      </div>

      {/* Outside the text column, at the width it has under an article (15a). */}
      <EditorialBoardInvitation />
    </Page>
  )
}

export { loader } from './_loader'
export { meta } from './_meta'
