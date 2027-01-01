// noinspection JSUnusedGlobalSymbols

import { useId } from 'react'
import { href } from 'react-router'
import { Badge } from '~/components/badge'
import { BadgeList } from '~/components/badge-list'
import { ContentRenderer } from '~/components/content-renderer'
import { EditorialBoardNextStep } from '~/components/editorial-board-next-step'
import { FeaturedImage } from '~/components/featured-image'
import { FeaturedImageCaption } from '~/components/featured-image-caption'
import { Headline } from '~/components/headline'
import { HeadlineGroup } from '~/components/headline-group'
import { ImageGallery } from '~/components/image-gallery'
import { NextStep } from '~/components/next-step'
import { NextStepHeading } from '~/components/next-step-heading'
import { NextStepLink } from '~/components/next-step-link'
import { NextStepText } from '~/components/next-step-text'
import { NextSteps } from '~/components/next-steps'
import { Page } from '~/components/page'
import { ParentLink } from '~/components/parent-link'
import { StatusTag } from '~/components/status-tag'
import { Subheadline } from '~/components/subheadline'
import { getParentBreadcrumb } from '~/utils/breadcrumbs'
import { showsPublishDate } from '~/utils/content-preview/shows-publish-date'
import { getPageFlightName } from '~/utils/page-flight/get-page-flight-name'
import styles from './_styles.module.css'
import type { Route } from './+types/route'

export { handle } from './_handle'
export { loader } from './_loader'
export { meta } from './_meta'

export default function ArticleRoute({
  loaderData,
  matches,
  params,
}: Route.ComponentProps) {
  const { article } = loaderData
  const parent = getParentBreadcrumb(matches)
  const galleryHeadingId = useId()

  return (
    <Page alignment={'start'}>
      {parent && <ParentLink to={parent.path}>{parent.label}</ParentLink>}

      {article.categories.length > 0 && (
        <BadgeList>
          {article.categories.map((category) => (
            <Badge
              isPreview={category.previewState !== null}
              key={category.slug}
              to={href('/articles/categories/:slug', {
                slug: category.slug,
              })}
            >
              {category.name}
            </Badge>
          ))}
        </BadgeList>
      )}

      <HeadlineGroup>
        <Headline>{article.title}</Headline>
        <Subheadline className={styles.subheadline}>
          <span>
            {article.authors.map((author) => author.name).join(', ')}
            {showsPublishDate(article.previewState) && (
              <>
                {' · '}
                {article.publishedAt.iso ? (
                  <time dateTime={article.publishedAt.iso}>
                    {article.publishedAt.formatted}
                  </time>
                ) : (
                  article.publishedAt.formatted
                )}
              </>
            )}
          </span>
          {article.previewState !== null && (
            <StatusTag muted state={article.previewState} />
          )}
        </Subheadline>
      </HeadlineGroup>

      {article.featuredImage && (
        <FeaturedImage
          alt={article.featuredImage.altText}
          flightName={getPageFlightName('article-image', article.id)}
          image={article.featuredImage.sources}
        >
          <FeaturedImageCaption>
            <ContentRenderer content={article.featuredImage.description} />
          </FeaturedImageCaption>
        </FeaturedImage>
      )}

      <ContentRenderer className={styles.text} content={article.content} />

      {article.images.length > 0 && (
        <section aria-labelledby={galleryHeadingId} className={styles.gallery}>
          <h2 className={styles.galleryHeading} id={galleryHeadingId}>
            Galerie
          </h2>
          {/* Keyed by article: the route component is reused across articles, and
              an open dialog or its index must not carry over to the next one. */}
          <ImageGallery
            images={article.images.map((image) => ({
              alt: image.altText,
              description: image.description ? (
                <ContentRenderer content={image.description} />
              ) : undefined,
              id: image.id,
              sources: image.sources,
            }))}
            key={params.articleSlug}
          />
        </section>
      )}

      {article.tags.length > 0 && (
        <footer className={styles.tags}>
          <span className={styles.tagsLabel}>Štítky</span>
          <BadgeList className={styles.tagList}>
            {article.tags.map((tag) => (
              <Badge
                isPreview={tag.previewState !== null}
                key={tag.slug}
                to={href('/articles/tags/:slug', { slug: tag.slug })}
                variant={'outlined'}
              >
                {tag.name}
              </Badge>
            ))}
          </BadgeList>
        </footer>
      )}

      {/* The same under every article, in previews too (design 12d). */}
      <NextSteps element={'aside'}>
        <EditorialBoardNextStep />
        <NextStep>
          <NextStepHeading>Podpořte nás</NextStepHeading>
          <NextStepText>
            I díky darům tiskneme Vedneměsíčník a&nbsp;provozujeme web.
          </NextStepText>
          <NextStepLink to={href('/donate')}>Darovat</NextStepLink>
        </NextStep>
      </NextSteps>
    </Page>
  )
}
