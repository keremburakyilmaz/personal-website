import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'kby-theme';
const THEME_COLORS = { light: '#f6f4ef', dark: '#101312' };

function isTheme(value) {
  return value === 'light' || value === 'dark';
}

function systemTheme() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function storedTheme() {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return isTheme(value) ? value : null;
  } catch (error) {
    return null;
  }
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', THEME_COLORS[theme]);
}

/**
 * Light / dark theme for the whole site. The first paint is handled by the
 * inline script in public/index.html; this keeps React in step with it,
 * remembers an explicit choice, and otherwise follows the system setting.
 */
export default function useTheme() {
  const [theme, setTheme] = useState(() => {
    const painted = document.documentElement.getAttribute('data-theme');
    return isTheme(painted) ? painted : storedTheme() || systemTheme();
  });

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    const query = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!query?.addEventListener) return undefined;

    const followSystem = (event) => {
      if (!storedTheme()) setTheme(event.matches ? 'dark' : 'light');
    };

    query.addEventListener('change', followSystem);
    return () => query.removeEventListener('change', followSystem);
  }, []);

  const toggleTheme = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark';
    const root = document.documentElement;

    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch (error) {
      // Private mode: the choice simply lasts for this visit.
    }

    root.classList.add('theme-switching');
    window.setTimeout(() => root.classList.remove('theme-switching'), 450);
    setTheme(next);
  }, [theme]);

  return { theme, toggleTheme };
}
