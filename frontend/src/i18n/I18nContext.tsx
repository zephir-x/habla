import { createContext, useContext } from 'react';
import type { UiLang } from '../types/api';
import { getDictionary, type AppDictionary } from './translations';

interface I18nContextValue {
  lang: UiLang;
  t: AppDictionary;
}

export const I18nContext = createContext<I18nContextValue>({
  lang: 'pl',
  t: getDictionary('pl'),
});

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
