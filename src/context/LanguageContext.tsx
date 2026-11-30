'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import hi from '../i18n/locales/hi.json';
import ur from '../i18n/locales/ur.json';
import en from '../i18n/locales/en.json';
import { enableBrowserTranslationCache } from '../lib/autoTranslate';

export type Language = 'hi' | 'ur' | 'en';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  t: (key: string, defaultText?: string) => string;
  isHindi: boolean;
  isUrdu: boolean;
  isEnglish: boolean;
  isHydrated: boolean;
  formatCurrency: (amount: number) => string;
}

const translations: Record<Language, Record<string, string>> = {
  hi: hi as Record<string, string>,
  ur: ur as Record<string, string>,
  en: en as Record<string, string>,
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Default to 'hi' so server and client initial render match 100% avoiding SSR hydration errors
  const [language, setLanguageState] = useState<Language>('hi');
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    enableBrowserTranslationCache();
    try {
      const saved = localStorage.getItem('mfct_lang') as Language;
      const initialLang = (saved === 'hi' || saved === 'ur' || saved === 'en') ? saved : 'hi';
      setLanguageState(initialLang);
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('lang', initialLang);
        document.documentElement.setAttribute('data-lang', initialLang);
        document.documentElement.setAttribute('dir', initialLang === 'ur' ? 'rtl' : 'ltr');
      }
    } catch { }
    setIsHydrated(true);
  }, []);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    if (typeof window !== 'undefined') {
      localStorage.setItem('mfct_lang', lang);
      document.documentElement.setAttribute('lang', lang);
      document.documentElement.setAttribute('data-lang', lang);
      document.documentElement.setAttribute('dir', lang === 'ur' ? 'rtl' : 'ltr');
    }
  };

  const toggleLanguage = () => {
    // Cycle: hi -> en -> hi (for website); handled by selector for admin
    setLanguage(language === 'hi' ? 'en' : 'hi');
  };

  const t = (key: string, defaultText?: string): string => {
    if (translations[language] && translations[language][key]) {
      return translations[language][key];
    }
    if (translations.en[key]) {
      return translations.en[key];
    }
    return defaultText || key;
  };

  const formatCurrency = (amount: number): string => {
    return '₹' + amount.toLocaleString('en-IN');
  };

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        toggleLanguage,
        t,
        isHindi: language === 'hi',
        isUrdu: language === 'ur',
        isEnglish: language === 'en',
        isHydrated,
        formatCurrency,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
