import type { LoaderFunctionArgs } from 'react-router'

import { requireAuthentication } from '~/utils/auth.server'
import { prisma } from '~/utils/db.server'
import { formatNumericDate } from '~/utils/format-numeric-date'
import { parseIdentityCheckFailure } from '~/utils/identity-check/parse-identity-check-failure'
import {
  createImageSources,
  imageSourceSelect,
} from '~/utils/image-store/create-image-sources'
import { canUseEmergencyPassword } from '~/utils/permissions/user/guards/can-use-emergency-password'
import { RECENT_AUTHENTICATION_MAX_AGE_MS } from '~/utils/recent-authentication'
import { getRecentSignInAttempts } from '~/utils/sign-in-attempts/get-recent-sign-in-attempts.server'
import { describeSignInMethods } from '~/utils/sign-in-methods/describe-sign-in-methods'
import { getSignInMethodSummary } from '~/utils/sign-in-methods/get-sign-in-method-summary.server'

import { parseSettingsContinue } from './utils/parse-settings-continue'

export const loader = async ({ request, url }: LoaderFunctionArgs) => {
  const { sessionId } = await requireAuthentication({ request, url })

  const session = await prisma.session.findUniqueOrThrow({
    select: {
      authenticatedAt: true,
      user: {
        select: {
          author: {
            select: {
              bio: true,
              name: true,
              role: { select: { name: true } },
              rosterId: true,
            },
          },
          createdAt: true,
          email: true,
          id: true,
          image: {
            select: imageSourceSelect,
          },
          passkeys: {
            orderBy: { createdAt: 'asc' },
            select: {
              createdAt: true,
              credentialDeviceType: true,
              id: true,
              kind: true,
              lastUsedAt: true,
              name: true,
            },
          },
          role: { select: { level: true, name: true } },
          sessions: {
            select: {
              id: true,
            },
            where: {
              expirationDate: {
                gt: new Date(),
              },
              id: {
                not: sessionId,
              },
            },
          },
          welcomeDismissedAt: true,
        },
      },
    },
    where: { id: sessionId },
  })

  const { user } = session
  const passkeyIds = user.passkeys.map((passkey) => passkey.id)
  const signInMethodSummary = await getSignInMethodSummary(user.id)

  // Password and two-factor are the emergency sign-in path: only Owner and
  // Administrator see them (design 29a).
  const emergencyPassword = canUseEmergencyPassword(user.role.level)
    ? {
        hasPassword: signInMethodSummary.hasPassword,
        isTwoFactorEnabled: signInMethodSummary.isTwoFactorEnabled,
        unusedBackupCodesCount: signInMethodSummary.unusedBackupCodesCount,
      }
    : null

  // Reopen only a dialog this account can open now; a hint for anything else
  // (a Member's password dialog, 2FA without a password) is dropped.
  const parsedContinue = parseSettingsContinue(url.searchParams, passkeyIds)
  const canReopen = (() => {
    switch (parsedContinue?.dialog) {
      case undefined:
      case 'remove-passkey':
      case 'add-passkey':
        return true
      case 'change-password':
        return emergencyPassword !== null
      case 'enable-two-factor':
        return (
          emergencyPassword?.hasPassword === true &&
          !emergencyPassword.isTwoFactorEnabled
        )
      case 'disable-two-factor':
        return emergencyPassword?.isTwoFactorEnabled === true
    }
  })()

  // A one-shot failure the identity check through Google returned with.
  const identityCheckFailure = parseIdentityCheckFailure(
    url.searchParams.get('identityCheck'),
  )

  return {
    emergencyPassword,
    identityCheckFailure,
    otherSessionsCount: user.sessions.length,
    passkeys: user.passkeys.map((passkey) => ({
      createdAt: formatNumericDate(passkey.createdAt),
      deviceType: passkey.credentialDeviceType,
      id: passkey.id,
      kind: passkey.kind,
      lastUsedAt:
        passkey.lastUsedAt === null
          ? null
          : formatNumericDate(passkey.lastUsedAt),
      name: passkey.name,
    })),
    // How long this session may still change sign-in methods without another
    // identity check. A duration, not a time: the browser's clock may be off.
    recentAuthenticationRemainingMs: Math.max(
      0,
      session.authenticatedAt.getTime() +
        RECENT_AUTHENTICATION_MAX_AGE_MS -
        Date.now(),
    ),
    settingsContinue: canReopen ? parsedContinue : null,
    // The welcome row (design 29e) offers a passkey to someone who signs in by
    // e-mail link: no passkey, no Google, not yet closed.
    showWelcome:
      user.passkeys.length === 0 &&
      !signInMethodSummary.isGoogleLinked &&
      user.welcomeDismissedAt === null,
    signInAttempts: await getRecentSignInAttempts({
      email: user.email,
      userId: user.id,
    }),
    // The same wording as the user detail (28e, by062t6n).
    signInMethods: describeSignInMethods(signInMethodSummary, {
      isPasswordSignInAllowed: process.env.ALLOW_PASSWORD_SIGN_IN === 'true',
    }),
    user: {
      authorBio: user.author.bio ?? '',
      authorName: user.author.name,
      authorRoleName: user.author.role.name,
      createdAt: formatNumericDate(user.createdAt),
      email: user.email,
      hasImage: user.image !== null,
      image: {
        altText: user.image?.altText ?? '',
        sources: createImageSources('user-image', user.image),
      },
      isGoogleLinked: signInMethodSummary.isGoogleLinked,
      // The newsroom's roster owns the name of its people (29b).
      isNameLocked: user.author.rosterId !== null,
      userRoleName: user.role.name,
    },
  }
}
