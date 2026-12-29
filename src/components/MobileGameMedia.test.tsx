// @vitest-environment jsdom

import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MobileGameMedia } from './MobileGameMedia';

describe('MobileGameMedia', () => {
  it('renders every mobile game image as a full-bleed cover without sibling compression', () => {
    const { container } = render(<MobileGameMedia src="https://images.example/icon.webp" title="Icon" />);
    const image = container.querySelector('img')!;
    expect(container.firstElementChild?.tagName).toBe('DIV');
    expect(container.firstElementChild?.className).toContain('relative block overflow-hidden bg-[#150f29]');
    expect(image.className).toContain('absolute inset-0 block h-full w-full max-w-none object-cover object-center');
    expect(image.className).not.toContain('object-contain');
    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
    fireEvent.load(image);
    expect(image.className).toContain('object-cover');
  });

  it('uses full-bleed cover framing by default and provides a fallback on image error', () => {
    const { container, rerender } = render(<MobileGameMedia src="https://images.example/banner.webp" title="Banner" />);
    const image = container.querySelector('img')!;
    expect(image.className).toContain('object-cover');
    expect(image.className).toContain('object-center');
    expect(image.className).toContain('absolute inset-0 block h-full w-full max-w-none');
    expect(container.firstElementChild?.className).not.toContain('backdrop-blur');
    fireEvent.error(image);
    expect(container.querySelector('img')).toBeNull();
    rerender(<MobileGameMedia src={null} title="No image" />);
    expect(container.querySelector('img')).toBeNull();
  });
});