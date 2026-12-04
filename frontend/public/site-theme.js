(() => {
  const key = 'vin-matrix:workspace-theme';
  const root = document.documentElement;
  const read = () => { try { return localStorage.getItem(key) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; } };
  const apply = (theme) => {
    root.dataset.vmTheme = theme;
    const button = document.getElementById('vm-static-theme-toggle');
    if (button) {
      button.textContent = theme === 'dark' ? '☀' : '☾';
      button.setAttribute('aria-label', theme === 'dark' ? 'Увімкнути світлу тему' : 'Увімкнути темну тему');
      button.setAttribute('aria-pressed', String(theme === 'dark'));
      button.title = theme === 'dark' ? 'Світла тема' : 'Темна тема';
    }
  };
  apply(read());
  document.addEventListener('DOMContentLoaded', () => {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'vm-static-theme-toggle';
    document.body.appendChild(button);
    apply(read());
    button.addEventListener('click', () => {
      const next = root.dataset.vmTheme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(key, next); } catch {}
      apply(next);
    });
  });
  window.addEventListener('storage', event => { if (event.key === key || event.key === null) apply(read()); });
})();
