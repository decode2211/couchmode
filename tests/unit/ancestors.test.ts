import { describe, expect, it } from 'vitest';
import { neutralizers, type AncestorStyle } from '../../src/content/ancestors';

/** An ancestor that affects nothing: the computed values of a plain <div>. */
const plain: AncestorStyle = {
  position: 'static',
  zIndex: 'auto',
  parentDisplay: 'block',
  opacity: '1',
  mixBlendMode: 'normal',
  isolation: 'auto',
  transform: 'none',
  translate: 'none',
  rotate: 'none',
  scale: 'none',
  perspective: 'none',
  filter: 'none',
  backdropFilter: 'none',
  clipPath: 'none',
  maskImage: 'none',
  contain: 'none',
  containerType: 'normal',
  willChange: 'auto',
  contentVisibility: 'visible',
};

const withStyle = (over: Partial<AncestorStyle>): AncestorStyle => ({ ...plain, ...over });

describe('neutralizers: ancestors that need no change', () => {
  it('returns nothing for a plain ancestor', () => {
    expect(neutralizers(plain)).toEqual([]);
  });

  it('treats empty strings (property not supported) as unset', () => {
    const unsupported = Object.fromEntries(
      Object.keys(plain).map((k) => [k, '']),
    ) as unknown as AncestorStyle;
    expect(neutralizers(unsupported)).toEqual([]);
  });

  it('leaves position: relative and absolute alone while z-index is auto', () => {
    expect(neutralizers(withStyle({ position: 'relative' }))).toEqual([]);
    expect(neutralizers(withStyle({ position: 'absolute' }))).toEqual([]);
  });

  it('leaves a static element with a z-index alone (z-index has no effect there)', () => {
    expect(neutralizers(withStyle({ zIndex: '5' }))).toEqual([]);
  });

  it('leaves contain: size, style and inline-size alone (no layout or paint containment)', () => {
    expect(neutralizers(withStyle({ contain: 'size' }))).toEqual([]);
    expect(neutralizers(withStyle({ contain: 'style' }))).toEqual([]);
  });

  it('leaves will-change values that create nothing alone', () => {
    expect(neutralizers(withStyle({ willChange: 'scroll-position' }))).toEqual([]);
    expect(neutralizers(withStyle({ willChange: 'left, top' }))).toEqual([]);
  });

  it('leaves content-visibility: visible alone', () => {
    expect(neutralizers(withStyle({ contentVisibility: 'visible' }))).toEqual([]);
  });
});

describe('neutralizers: containing blocks for position: fixed', () => {
  it.each([
    [{ transform: 'matrix(1, 0, 0, 1, 0, 0)' }, ['transform', 'none']],
    [{ translate: '10px 0px' }, ['translate', 'none']],
    [{ rotate: '45deg' }, ['rotate', 'none']],
    [{ scale: '1.5' }, ['scale', 'none']],
    [{ perspective: '500px' }, ['perspective', 'none']],
    [{ filter: 'blur(2px)' }, ['filter', 'none']],
    [{ backdropFilter: 'blur(2px)' }, ['backdrop-filter', 'none']],
    [{ contain: 'layout' }, ['contain', 'none']],
    [{ contain: 'paint' }, ['contain', 'none']],
    [{ contain: 'strict' }, ['contain', 'none']],
    [{ contain: 'content' }, ['contain', 'none']],
    [{ contain: 'size layout style paint' }, ['contain', 'none']],
    [{ containerType: 'size' }, ['container-type', 'normal']],
    [{ containerType: 'inline-size' }, ['container-type', 'normal']],
    [{ contentVisibility: 'auto' }, ['content-visibility', 'visible']],
    [{ contentVisibility: 'hidden' }, ['content-visibility', 'visible']],
    [{ willChange: 'transform' }, ['will-change', 'auto']],
    [{ willChange: 'opacity, transform' }, ['will-change', 'auto']],
    [{ willChange: 'filter' }, ['will-change', 'auto']],
    [{ willChange: 'perspective' }, ['will-change', 'auto']],
    [{ willChange: 'contain' }, ['will-change', 'auto']],
  ] as Array<[Partial<AncestorStyle>, [string, string]]>)('%j -> %j', (over, expected) => {
    expect(neutralizers(withStyle(over))).toContainEqual(expected);
  });

  it('combines several breakers on one ancestor', () => {
    const result = neutralizers(
      withStyle({ transform: 'matrix(1,0,0,1,0,0)', filter: 'blur(1px)', contain: 'layout paint' }),
    );
    expect(result).toEqual([
      ['transform', 'none'],
      ['filter', 'none'],
      ['contain', 'none'],
    ]);
  });
});

describe('neutralizers: stacking contexts', () => {
  it.each([
    [{ opacity: '0.99' }, ['opacity', '1']],
    [{ opacity: '0' }, ['opacity', '1']],
    [{ mixBlendMode: 'multiply' }, ['mix-blend-mode', 'normal']],
    [{ isolation: 'isolate' }, ['isolation', 'auto']],
    [{ clipPath: 'circle(50%)' }, ['clip-path', 'none']],
    [{ maskImage: 'linear-gradient(black, transparent)' }, ['mask-image', 'none']],
    [{ willChange: 'opacity' }, ['will-change', 'auto']],
  ] as Array<[Partial<AncestorStyle>, [string, string]]>)('%j -> %j', (over, expected) => {
    expect(neutralizers(withStyle(over))).toContainEqual(expected);
  });

  it('flattens a positioned ancestor with a z-index', () => {
    expect(neutralizers(withStyle({ position: 'relative', zIndex: '1' }))).toEqual([
      ['z-index', 'auto'],
    ]);
    expect(neutralizers(withStyle({ position: 'absolute', zIndex: '0' }))).toEqual([
      ['z-index', 'auto'],
    ]);
  });

  it('flattens a flex or grid item with a z-index even without a position', () => {
    expect(neutralizers(withStyle({ zIndex: '3', parentDisplay: 'flex' }))).toEqual([
      ['z-index', 'auto'],
    ]);
    expect(neutralizers(withStyle({ zIndex: '3', parentDisplay: 'inline-grid' }))).toEqual([
      ['z-index', 'auto'],
    ]);
  });

  it('makes a fixed or sticky ancestor static', () => {
    expect(neutralizers(withStyle({ position: 'fixed' }))).toEqual([['position', 'static']]);
    expect(neutralizers(withStyle({ position: 'sticky' }))).toEqual([['position', 'static']]);
  });

  it('does not bother with z-index once a fixed ancestor becomes static in a block parent', () => {
    expect(neutralizers(withStyle({ position: 'fixed', zIndex: '9999' }))).toEqual([
      ['position', 'static'],
    ]);
  });

  it('still resets z-index for a fixed ancestor that is a flex item', () => {
    expect(
      neutralizers(withStyle({ position: 'fixed', zIndex: '9999', parentDisplay: 'flex' })),
    ).toEqual([
      ['position', 'static'],
      ['z-index', 'auto'],
    ]);
  });
});
