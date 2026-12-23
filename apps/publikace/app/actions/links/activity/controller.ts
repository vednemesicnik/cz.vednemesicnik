import { createController } from 'remix/router'

import { routes } from '../../../routes.ts'
import { type ActivityAnswerOptions, answerAction, showAnswerAction } from './answer-activity.tsx'

/** The answer to the activity question whether somebody is still in the newsroom (#1591). */
export default function createActivityController(options: ActivityAnswerOptions) {
  return createController(routes.links.activity, {
    actions: {
      answer: answerAction(options),
      show: showAnswerAction(options),
    },
  })
}
