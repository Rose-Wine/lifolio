// Apply the device preference before the journal paints, even on the login page.
(() => {
  let theme
  try { theme = localStorage.getItem('lifolio.theme') } catch {}
  document.documentElement.dataset.theme = theme === 'dark' || theme === 'light'
    ? theme : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
})()
