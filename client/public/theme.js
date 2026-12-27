// Start in light mode unless the user chose dark mode in Lifolio.
(() => {
  let theme
  try { theme = localStorage.getItem('lifolio.theme') } catch {}
  document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light'
})()
