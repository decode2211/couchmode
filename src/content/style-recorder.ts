/**
 * Records the original inline style of every element we touch and puts it back
 * exactly: values, `!important` priorities, declaration order, and the absence
 * of a style attribute when there was none.
 */

interface PropRecord {
  value: string;
  priority: string;
}

interface ElementRecord {
  /** The raw `style` attribute text before we touched the element (null = no attribute). */
  attrBefore: string | null;
  /** Each property we set, with its original value and priority ('' value = was absent). */
  props: Map<string, PropRecord>;
}

export class StyleRecorder {
  private readonly records = new Map<HTMLElement, ElementRecord>();

  /**
   * Sets an inline property, remembering what it was before the first time we
   * touch it. Priority defaults to 'important' so our value beats site rules.
   */
  set(
    el: HTMLElement,
    prop: string,
    value: string,
    priority: 'important' | '' = 'important',
  ): void {
    let record = this.records.get(el);
    if (!record) {
      record = { attrBefore: el.getAttribute('style'), props: new Map() };
      this.records.set(el, record);
    }
    if (!record.props.has(prop)) {
      record.props.set(prop, {
        value: el.style.getPropertyValue(prop),
        priority: el.style.getPropertyPriority(prop),
      });
    }
    el.style.setProperty(prop, value, priority);
  }

  has(el: HTMLElement): boolean {
    return this.records.has(el);
  }

  get size(): number {
    return this.records.size;
  }

  /** Restores one element and forgets it. */
  restore(el: HTMLElement): void {
    const record = this.records.get(el);
    if (!record) return;
    this.records.delete(el);

    // Put back only the properties we changed, so anything the site changed
    // meanwhile on other properties is left alone.
    for (const [prop, original] of record.props) {
      if (original.value === '') el.style.removeProperty(prop);
      else el.style.setProperty(prop, original.value, original.priority);
    }

    // Chrome quirk: once inline style has been changed through the CSSOM, the style
    // attribute is serialised lazily, and removeAttribute('style') does nothing until it
    // has been read (hasAttribute stays true and it reads back as ""). Reading it once
    // forces the sync, so the removal below really removes it.
    void el.getAttribute('style');

    // If the element's style is now equivalent to the original, put back the
    // original attribute text byte for byte (or remove the attribute).
    if (record.attrBefore === null) {
      if (el.style.length === 0) el.removeAttribute('style');
    } else {
      const probe = document.createElement('span');
      probe.setAttribute('style', record.attrBefore);
      if (probe.style.cssText === el.style.cssText) el.setAttribute('style', record.attrBefore);
    }
  }

  restoreAll(): void {
    for (const el of [...this.records.keys()]) this.restore(el);
  }
}
