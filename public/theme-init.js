(function () {
  try {
    var saved = localStorage.getItem('ziwei-theme');
    if (saved === 'light' || saved === 'dark') {
      document.documentElement.setAttribute('data-theme', saved);
    }
  } catch (_) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
})();
