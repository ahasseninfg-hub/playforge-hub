import { ar } from './ar';
import { en, type TranslationDict } from './en';
import type { Language } from '../types';

export const dictionaries: Record<Language, TranslationDict> = {
  en,
  ar,
};
