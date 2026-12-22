import { describe, expect, it } from 'vitest';
import { normalizeSupabaseBaseUrl } from './supabaseUrl';

describe('normalizeSupabaseBaseUrl', () => {
  it('trims whitespace and surrounding quotes and removes a trailing REST path', () => {
    expect(normalizeSupabaseBaseUrl('  "https://project.supabase.co/rest/v1/"  '))
      .toBe('https://project.supabase.co');
  });

  it('removes repeated REST suffixes and preserves a normal project URL', () => {
    expect(normalizeSupabaseBaseUrl('https://project.supabase.co/rest/v1/rest/v1/'))
      .toBe('https://project.supabase.co');
    expect(normalizeSupabaseBaseUrl(' https://project.supabase.co/ '))
      .toBe('https://project.supabase.co');
  });

  it('returns undefined for empty values', () => {
    expect(normalizeSupabaseBaseUrl('  ')).toBeUndefined();
    expect(normalizeSupabaseBaseUrl(undefined)).toBeUndefined();
  });
});