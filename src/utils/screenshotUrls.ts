export function normalizeScreenshotUrls(screenshots: string[] | null | undefined): string[] {
  return (screenshots ?? [])
    .map((url) => url.trim())
    .filter((url) => url.length > 0 && !/^(?:blob|data):/i.test(url));
}
