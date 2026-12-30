import { createController } from 'remix/router'

import { routes } from '../../../routes.ts'
import { createRule, showBlankRule, showRuleFromInvoice } from './add-rule.tsx'
import { askDeleteRule, deleteRule } from './delete-rule.ts'
import { showRuleForm, updateRule } from './edit-rule.tsx'
import { askEndRule, endRule } from './end-rule.ts'
import { pauseRule, resumeRule } from './pause-rule.ts'
import { showRule } from './show-rule.ts'
import { showRules } from './show-rules.tsx'
import { showSchedule } from './show-schedule.ts'
import { pickSource, startRule } from './start-rule.tsx'

/** _Opakování_: the standing orders of one customer. */
export default createController(routes.customers.recurrence, {
  actions: {
    askDelete: askDeleteRule,
    askEnd: askEndRule,
    blank: showBlankRule,
    create: createRule,
    delete: deleteRule,
    edit: showRuleForm,
    end: endRule,
    fromInvoice: showRuleFromInvoice,
    index: showRules,
    new: startRule,
    pause: pauseRule,
    pick: pickSource,
    resume: resumeRule,
    rule: showRule,
    schedule: showSchedule,
    update: updateRule,
  },
})
