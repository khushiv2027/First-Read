// Dark / light theme switch, remembered per visitor (dark by default).
(function () {
  const root = document.documentElement;
  const set = t => { root.dataset.theme = t; try { localStorage.setItem('fr-theme', t); } catch (e) {} const b = document.getElementById('themeT'); if (b) { b.textContent = t === 'dark' ? '☀' : '☾'; b.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'); b.title = b.getAttribute('aria-label'); } };
  document.addEventListener('DOMContentLoaded', () => { set(root.dataset.theme || 'dark'); const b = document.getElementById('themeT'); if (b) b.onclick = () => set(root.dataset.theme === 'dark' ? 'light' : 'dark'); });
})();
