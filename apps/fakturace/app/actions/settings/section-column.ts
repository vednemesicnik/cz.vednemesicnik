import { css } from 'remix/component'

/**
 * How wide a settings section is allowed to get.
 *
 * `9a` draws every section in a 572px frame with 28px of padding, and the blocks inside it
 * take 440px and 400px — so the drawn column is about 516px and the things in it are nearly
 * as wide. The page it lands on is more than twice that, and a form left to fill it puts a
 * 1000px input under a label reading *PSČ*.
 *
 * Capping is what the design does elsewhere too rather than an inference from one frame: the
 * rozcestník is held to 780px inside a pane half again as wide.
 */
export const sectionColumnStyle = css({ maxWidth: '516px' })
