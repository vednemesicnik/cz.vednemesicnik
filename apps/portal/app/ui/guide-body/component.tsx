import { toJsxRuntime } from 'hast-util-to-jsx-runtime'
import type { Handle, Props, RemixNode } from 'remix/component'
import { Fragment, jsx, jsxs } from 'remix/component/jsx-runtime'
import { Prose } from '@vednemesicnik/ui/public/prose/component.tsx'
import { ProseTable } from '@vednemesicnik/ui/public/prose-table/component.tsx'

import { safeTree } from '../../domain/markdown/safe-tree.ts'
import { TABLE_LABEL } from './guide-body-words.ts'

/* A table of the guide in the frame that scrolls it on its own (`12d`). */
function FramedTable(handle: Handle<Props<'table'>>) {
  return () => (
    <ProseTable label={TABLE_LABEL}>
      <table {...handle.props} />
    </ProseTable>
  )
}

/**
 * A guide's body as its readers see it (`12b`, `13a`'s preview): the Markdown through
 * `safeTree`, drawn as elements by the component runtime, so every text is escaped like any other
 * and no HTML is ever set from a string. A body the save would refuse as too deep is shown as the
 * text it is.
 */
export function GuideBody(handle: Handle<{ body: string }>) {
  return () => {
    let tree = safeTree(handle.props.body)
    if (tree === null) {
      return (
        <Prose>
          <pre>{handle.props.body}</pre>
        </Prose>
      )
    }
    let content = toJsxRuntime(tree, {
      Fragment,
      /* The runtime calls a Remix component with its handle, which the typings, written for React, cannot say. */
      components: { table: FramedTable as never },
      elementAttributeNameCase: 'html',
      /* A cell's alignment stays the `align` the allow-list checked, which `Prose` draws, rather
         than becoming a `style`. */
      tableCellAlignToStyle: false,
      jsx: jsx as never,
      jsxs: jsxs as never,
    }) as RemixNode
    return <Prose>{content}</Prose>
  }
}
