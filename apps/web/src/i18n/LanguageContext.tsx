import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useStoredState } from '../hooks/useStoredState.ts';
import { STORAGE_KEYS } from '../lib/storage.ts';
import {
  DEFAULT_LANGUAGE,
  allergenLabel,
  categoryLabel,
  isLanguage,
  translate,
  type Language,
  type MessageKey,
} from './messages.ts';

type Translator = {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: MessageKey, values?: Record<string, string | number>) => string;
  allergen: (code: string, fallback: string) => string;
  category: (category: string) => string;
};

const LanguageContext = createContext<Translator | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useStoredState<Language>(
    STORAGE_KEYS.language,
    (value) => (isLanguage(value) ? value : null),
    DEFAULT_LANGUAGE,
  );

  // Assistive technology reads the page in the language <html> declares, so
  // the switch has to move it too (NFR-24).
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const value = useMemo<Translator>(
    () => ({
      language,
      setLanguage,
      t: (key, values) => translate(language, key, values),
      allergen: (code, fallback) => allergenLabel(language, code, fallback),
      category: (category) => categoryLabel(language, category),
    }),
    [language, setLanguage],
  );

  return <LanguageContext value={value}>{children}</LanguageContext>;
}

export function useTranslation(): Translator {
  const value = useContext(LanguageContext);
  if (!value) throw new Error('useTranslation needs a LanguageProvider above it');
  return value;
}
