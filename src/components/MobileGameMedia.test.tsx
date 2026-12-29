// @vitest-environment jsdom

import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MobileGameMedia } from './MobileGameMedia';

describe('MobileGameMedia', () => {
  it('keeps square app icons contained in a dark ambient frame', () => {
    const { container } = render(<MobileGameMedia src="https://images.example/icon.webp" title="Icon" framing="icon" />);
    const image = container.querySelector('img')!;
    expect(image.className).toContain('object-contain');
    expect(image.className).toContain('aspect-square');
    expect(image.className).toContain('rounded-2xl');
    expect(container.firstElementChild?.className).toContain('from-violet-950/80');
    Object.defineProperties(image, { naturalWidth: { configurable: true, value: 512 }, naturalHeight: { configurable: true, value: 512 } });
    fireEvent.load(image);
    expect(image.className).toContain('object-contain');
  });

  it('uses full-bleed cover framing by default and provides a fallback on image error', () => {
    const { container, rerender } = render(<MobileGameMedia src="https://images.example/banner.webp" title="Banner" />);
    const image = container.querySelector('img')!;
    expect(image.className).toContain('object-cover');
    expect(image.className).toContain('object-center');
    expect(image.className).toContain('absolute inset-0 h-full w-full');
    expect(container.firstElementChild?.className).not.toContain('backdrop-blur');
    fireEvent.error(image);
    expect(container.querySelector('img')).toBeNull();
    rerender(<MobileGameMedia src={null} title="No image" />);
    expect(container.querySelector('img')).toBeNull();
  });
});