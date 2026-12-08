import { BRAND_CONFIG } from '../config/brand';
import type { SanitizeResult } from '../types';

const STRICT_CSP_META =
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; font-src data:; media-src data: blob:;">';

/**
 * Strips markdown code fences and any conversational text outside <!DOCTYPE html> ... </html>.
 * Enforces structural validity, the 500 KB payload limit, and removes dangerous sandbox escape patterns.
 */
export function sanitizeGameHtml(rawInput: string): SanitizeResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!rawInput || !rawInput.trim()) {
    return {
      ok: false,
      sanitizedHtml: '',
      byteSize: 0,
      errors: ['No HTML code provided.'],
      warnings: [],
    };
  }

  let cleaned = rawInput.trim();

  // 1. Strip markdown fences (e.g. ```html ... ```)
  const fencedMatch = cleaned.match(/```(?:html|htm)?\s*([\s\S]*?)\s*```/i);
  if (fencedMatch && fencedMatch[1]) {
    cleaned = fencedMatch[1].trim();
    warnings.push('Stripped markdown code fences around HTML.');
  } else {
    cleaned = cleaned.replace(/^```(?:html|htm)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }

  // 2. Trim conversational text before <!DOCTYPE html> or <html and after </html>
  const doctypeIdx = cleaned.search(/<!doctype\s+html/i);
  const htmlStartIdx = cleaned.search(/<html[\s>]/i);
  const startIdx = doctypeIdx !== -1 ? doctypeIdx : htmlStartIdx;
  if (startIdx > 0) {
    cleaned = cleaned.slice(startIdx);
    warnings.push('Removed extra introductory text before HTML document.');
  }

  const htmlEndMatch = cleaned.match(/<\/html\s*>/i);
  if (htmlEndMatch && htmlEndMatch.index !== undefined) {
    const endPos = htmlEndMatch.index + htmlEndMatch[0].length;
    if (endPos < cleaned.length) {
      cleaned = cleaned.slice(0, endPos);
      warnings.push('Removed extra trailing text after </html>.');
    }
  }

  // 3. Structural validation
  const hasHtml = /<html[\s>]/i.test(cleaned);
  const hasBody = /<body[\s>]/i.test(cleaned);
  const hasScriptOrCanvas = /<script[\s>]/i.test(cleaned) || /<canvas[\s>]/i.test(cleaned);

  if (!hasHtml) errors.push('Missing <html> root element.');
  if (!hasBody) errors.push('Missing <body> element.');
  if (!hasScriptOrCanvas) errors.push('Missing playable <script> or <canvas> element.');

  // 4. Block / strip dangerous patterns
  const forbiddenParentPattern = /\b(?:window\.parent|window\.top|top\.location|parent\.location|frameElement)\b/gi;
  if (forbiddenParentPattern.test(cleaned)) {
    cleaned = cleaned.replace(forbiddenParentPattern, '/* blocked-parent-access */ undefined');
    warnings.push('Neutralized parent/top window access references.');
  }

  const externalScriptRegex = /<script\b[^>]*\bsrc\s*=\s*(['"])https?:\/\/[^'"]*\1[^>]*>[\s\S]*?<\/script>/gi;
  if (externalScriptRegex.test(cleaned)) {
    cleaned = cleaned.replace(externalScriptRegex, '<!-- blocked external script -->');
    warnings.push('Removed external <script src="..."> tag (only inline scripts are permitted).');
  }

  const nestedIframeRegex = /<iframe\b[^>]*>[\s\S]*?<\/iframe>|<iframe\b[^>]*\/?>/gi;
  if (nestedIframeRegex.test(cleaned)) {
    cleaned = cleaned.replace(nestedIframeRegex, '<!-- blocked nested iframe -->');
    warnings.push('Removed nested <iframe> element.');
  }

  const baseTagRegex = /<base\b[^>]*>/gi;
  if (baseTagRegex.test(cleaned)) {
    cleaned = cleaned.replace(baseTagRegex, '');
    warnings.push('Removed <base> tag.');
  }

  // Strip any pre-existing CSP meta tags so our hardened CSP is authoritative
  cleaned = cleaned.replace(
    /<meta\b[^>]*http-equiv\s*=\s*(['"])Content-Security-Policy\1[^>]*>/gi,
    ''
  );

  // 5. Inject hardened CSP inside <head> (or create <head> if missing)
  if (/<head[\s>]/i.test(cleaned)) {
    cleaned = cleaned.replace(/<head([^>]*)>/i, `<head$1>\n    ${STRICT_CSP_META}`);
  } else if (/<html[\s>]/i.test(cleaned)) {
    cleaned = cleaned.replace(/<html([^>]*)>/i, `<html$1>\n  <head>\n    ${STRICT_CSP_META}\n  </head>`);
  }

  // 6. Enforce 500 KB max byte limit
  const byteSize = new TextEncoder().encode(cleaned).length;
  if (byteSize > BRAND_CONFIG.maxHtmlBytes) {
    errors.push(
      `HTML payload (${(byteSize / 1024).toFixed(1)} KB) exceeds the 500 KB (${BRAND_CONFIG.maxHtmlBytes} bytes) limit.`
    );
  }

  return {
    ok: errors.length === 0,
    sanitizedHtml: cleaned,
    byteSize,
    errors,
    warnings,
  };
}
