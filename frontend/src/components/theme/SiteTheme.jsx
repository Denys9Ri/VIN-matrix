import React, { createContext, useContext, useLayoutEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { readTheme, nextTheme, storeTheme, WORKSPACE_THEME_KEY } from '../../utils/workspaceTheme.js';

const SiteThemeContext = createContext(null);

export function SiteThemeProvider({ children }) {
  const [theme, setTheme] = useState(readTheme);
  useLayoutEffect(() => {
    document.documentElement.dataset.vmTheme = theme;
    const sync = event => {
      if (event.key === WORKSPACE_THEME_KEY || event.key === null) setTheme(readTheme());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [theme]);
  const toggleTheme = () => {
    const next = nextTheme(theme);
    storeTheme(next);
    setTheme(next);
  };
  return <SiteThemeContext.Provider value={{ theme, toggleTheme }}>{children}</SiteThemeContext.Provider>;
}

export function useSiteTheme() {
  return useContext(SiteThemeContext);
}

export function PublicThemeToggle({ className = 'vm-public-theme-toggle' } = {}) {
  const { theme, toggleTheme } = useSiteTheme();
  return <button type="button" className={className} onClick={toggleTheme}
    aria-label={theme === 'dark' ? 'Увімкнути світлу тему' : 'Увімкнути темну тему'}
    aria-pressed={theme === 'dark'} title={theme === 'dark' ? 'Світла тема' : 'Темна тема'}>
    {theme === 'dark' ? <Sun size={20} aria-hidden="true"/> : <Moon size={20} aria-hidden="true"/>}
  </button>;
}
