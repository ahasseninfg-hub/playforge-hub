export type ImageCompressionKind = 'cover' | 'screenshot' | 'avatar';

export interface ImageCompressionResult {
  file: File;
  originalSize: number;
  compressedSize: number;
  savingsPercent: number;
}

const MAX_COMPRESSED_BYTES = 120 * 1024;
const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_DIMENSIONS: Record<ImageCompressionKind, { width: number; height: number }> = {
  cover: { width: 1280, height: 720 },
  screenshot: { width: 1440, height: 1440 },
  avatar: { width: 512, height: 512 },
};

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function compressImageToWebP(
  input: File,
  kind: ImageCompressionKind = 'cover'
): Promise<ImageCompressionResult> {
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(input.type)) {
    throw new Error('Choose a PNG, JPEG, WebP, or GIF image.');
  }
  if (input.size > MAX_INPUT_BYTES) {
    throw new Error('Images must be smaller than 20 MB before compression.');
  }

  const objectUrl = URL.createObjectURL(input);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('The selected image could not be decoded.'));
      element.src = objectUrl;
    });

    const bounds = MAX_DIMENSIONS[kind];
    let scale = Math.min(1, bounds.width / image.naturalWidth, bounds.height / image.naturalHeight);
    let quality = 0.82;
    let output: Blob | null = null;
    let outputType = 'image/webp';

    for (let attempt = 0; attempt < 20; attempt += 1) {
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image compression is unavailable in this browser.');

      context.drawImage(image, 0, 0, width, height);
      output = await canvasToBlob(canvas, 'image/webp', quality);
      if (!output || output.type !== 'image/webp') {
        outputType = 'image/jpeg';
        output = await canvasToBlob(canvas, outputType, quality);
      }
      if (!output) throw new Error('The browser could not encode the compressed image.');
      if (output.type !== outputType) {
        throw new Error('The browser returned an unsupported image format.');
      }
      if (output.size <= MAX_COMPRESSED_BYTES) break;

      if (quality > 0.42) quality = Math.max(0.42, quality - 0.08);
      else if (scale > 0.25) scale = Math.max(0.25, scale * 0.82);
      else if (quality > 0.2) quality = Math.max(0.2, quality - 0.04);
      else scale = Math.max(0.08, scale * 0.7);
    }
    if (!output || output.size > MAX_COMPRESSED_BYTES) {
      throw new Error('This image could not be compressed below 120 KB. Choose a simpler image.');
    }

    const extension = outputType === 'image/webp' ? 'webp' : 'jpg';
    const filename = `${input.name.replace(/\.[^.]+$/, '') || 'image'}.${extension}`;
    const file = new File([output], filename, {
      type: outputType,
      lastModified: Date.now(),
    });
    return {
      file,
      originalSize: input.size,
      compressedSize: file.size,
      savingsPercent: input.size ? Math.max(0, (1 - file.size / input.size) * 100) : 0,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
