/**
 * Fill-window mode makes the player `position: fixed` so it can cover the window.
 * Two kinds of ancestor stop that from working:
 *
 *  1. Containing-block creators. A fixed element is positioned against the window
 *     only if no ancestor has transform, translate/rotate/scale, perspective, filter,
 *     backdrop-filter, layout or paint containment (contain, container-type,
 *     content-visibility) or a will-change that names one of those. Otherwise it is
 *     positioned against that ancestor, and its box (and overflow) clip it.
 *  2. Stacking-context creators. An ancestor with a z-index, opacity below 1, a
 *     blend mode, isolation, clip-path, mask, or fixed/sticky position traps the
 *     player in its own stacking layer, so a site header with a higher z-index
 *     could still paint over the "full window" player.
 *
 * `neutralizers` says which declarations undo those on one ancestor. They are
 * applied as inline !important styles through the StyleRecorder, so they are
 * restored exactly when fill mode ends. The video element is never moved.
 */

export interface AncestorStyle {
  position: string;
  zIndex: string;
  /** display of the element's parent, since flex/grid items honour z-index without a position. */
  parentDisplay: string;
  opacity: string;
  mixBlendMode: string;
  isolation: string;
  transform: string;
  translate: string;
  rotate: string;
  scale: string;
  perspective: string;
  filter: string;
  backdropFilter: string;
  clipPath: string;
  maskImage: string;
  contain: string;
  containerType: string;
  willChange: string;
  contentVisibility: string;
}

export type Declaration = readonly [property: string, value: string];

const isNone = (v: string): boolean => v === '' || v === 'none';

/** will-change values that create a containing block or a stacking context. */
const WILL_CHANGE =
  /(^|[\s,])(transform|perspective|filter|backdrop-filter|translate|rotate|scale|contain|opacity|mix-blend-mode|clip-path|mask|isolation|z-index)([\s,]|$)/;

/** contain values that include layout or paint containment. */
const CONTAIN = /\b(layout|paint|strict|content)\b/;

export function neutralizers(s: AncestorStyle): Declaration[] {
  const out: Declaration[] = [];

  // Containing block for fixed descendants (these also create a stacking context).
  if (!isNone(s.transform)) out.push(['transform', 'none']);
  if (!isNone(s.translate)) out.push(['translate', 'none']);
  if (!isNone(s.rotate)) out.push(['rotate', 'none']);
  if (!isNone(s.scale)) out.push(['scale', 'none']);
  if (!isNone(s.perspective)) out.push(['perspective', 'none']);
  if (!isNone(s.filter)) out.push(['filter', 'none']);
  if (!isNone(s.backdropFilter)) out.push(['backdrop-filter', 'none']);
  if (CONTAIN.test(s.contain)) out.push(['contain', 'none']);
  if (s.containerType === 'size' || s.containerType === 'inline-size') {
    out.push(['container-type', 'normal']);
  }
  if (s.contentVisibility === 'auto' || s.contentVisibility === 'hidden') {
    out.push(['content-visibility', 'visible']);
  }
  if (WILL_CHANGE.test(s.willChange)) out.push(['will-change', 'auto']);

  // Stacking contexts that would trap the player below other parts of the page.
  const opacity = parseFloat(s.opacity);
  if (Number.isFinite(opacity) && opacity < 1) out.push(['opacity', '1']);
  if (s.mixBlendMode !== '' && s.mixBlendMode !== 'normal') out.push(['mix-blend-mode', 'normal']);
  if (s.isolation === 'isolate') out.push(['isolation', 'auto']);
  if (!isNone(s.clipPath)) out.push(['clip-path', 'none']);
  if (!isNone(s.maskImage)) out.push(['mask-image', 'none']);

  // Position: fixed and sticky always make a stacking context, so drop them to static.
  const takesOutOfFlow = s.position === 'fixed' || s.position === 'sticky';
  if (takesOutOfFlow) out.push(['position', 'static']);
  const effectivePosition = takesOutOfFlow ? 'static' : s.position;
  const flexOrGridItem = /flex|grid/.test(s.parentDisplay);
  if (
    s.zIndex !== 'auto' &&
    s.zIndex !== '' &&
    (effectivePosition !== 'static' || flexOrGridItem)
  ) {
    out.push(['z-index', 'auto']);
  }

  return out;
}

/** Reads the computed style properties that `neutralizers` looks at. */
export function readAncestorStyle(el: Element): AncestorStyle {
  const cs = getComputedStyle(el);
  const parent = el.parentElement;
  const get = (name: string): string => cs.getPropertyValue(name).trim();
  return {
    position: get('position'),
    zIndex: get('z-index'),
    parentDisplay: parent ? getComputedStyle(parent).getPropertyValue('display').trim() : '',
    opacity: get('opacity'),
    mixBlendMode: get('mix-blend-mode'),
    isolation: get('isolation'),
    transform: get('transform'),
    translate: get('translate'),
    rotate: get('rotate'),
    scale: get('scale'),
    perspective: get('perspective'),
    filter: get('filter'),
    backdropFilter: get('backdrop-filter'),
    clipPath: get('clip-path'),
    maskImage: get('mask-image'),
    contain: get('contain'),
    containerType: get('container-type'),
    willChange: get('will-change'),
    contentVisibility: get('content-visibility'),
  };
}

/** Every ancestor of `el`, nearest first, up to and including <html>. */
export function ancestorsOf(el: Element): HTMLElement[] {
  const chain: HTMLElement[] = [];
  for (let a = el.parentElement; a; a = a.parentElement) chain.push(a);
  return chain;
}
