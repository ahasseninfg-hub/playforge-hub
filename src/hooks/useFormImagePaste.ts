import { useCallback, useState } from 'react';
import type React from 'react';
import {
  resolveFormImagePasteTarget,
  routeClipboardImagePaste,
  type FormImagePasteTarget,
} from '../utils/clipboardImage';

interface UseFormImagePasteOptions {
  coverIsSet: boolean;
  screenshotsAvailable?: boolean;
  onCover: (file: File) => void;
  onScreenshots?: (files: File[]) => void;
}

export function useFormImagePaste({
  coverIsSet,
  screenshotsAvailable = false,
  onCover,
  onScreenshots,
}: UseFormImagePasteOptions) {
  const [explicitTarget, setExplicitTarget] = useState<FormImagePasteTarget | null>(null);
  const target = resolveFormImagePasteTarget(explicitTarget, coverIsSet, screenshotsAvailable);

  const handleFormPaste = useCallback((event: React.ClipboardEvent<HTMLElement>) => {
    if (event.defaultPrevented) return;
    routeClipboardImagePaste(
      event.clipboardData,
      target,
      { onCover, onScreenshots },
      () => event.preventDefault(),
    );
  }, [onCover, onScreenshots, target]);

  const selectTarget = useCallback((nextTarget: FormImagePasteTarget) => {
    setExplicitTarget(nextTarget);
  }, []);

  return { target, selectTarget, handleFormPaste };
}