import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const LANG_KEY = 'farmfresh_lang';
const LanguageContext = createContext({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  tr: (en) => en,
});

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState('en');

  useEffect(() => {
    AsyncStorage.getItem(LANG_KEY)
      .then((saved) => {
        if (saved === 'en' || saved === 'ta') {
          setLangState(saved);
        }
      })
      .catch(() => {});
  }, []);

  async function setLang(next) {
    const clean = next === 'ta' ? 'ta' : 'en';
    setLangState(clean);
    try {
      await AsyncStorage.setItem(LANG_KEY, clean);
    } catch (_) {}
  }

  function toggleLang() {
    setLang(lang === 'en' ? 'ta' : 'en');
  }

  function tr(enText, taText) {
    return lang === 'ta' && taText ? taText : enText;
  }

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, tr }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
