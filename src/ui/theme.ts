import { byId } from './dom';

export function initTheme(): void {
  const root = document.documentElement;
  const btn = byId<HTMLButtonElement>('theme');
  const isDark = () => {
    const t = root.getAttribute('data-theme');
    return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  };
  const label = () => (btn.textContent = isDark() ? 'Light mode' : 'Dark mode');
  btn.addEventListener('click', () => {
    const next = isDark() ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try {
      localStorage.setItem('theme', next);
    } catch {
      /* storage can be blocked; the choice just won't be remembered */
    }
    label();
  });
  label();
}
