// Shared navigation — current-page highlighting and mobile hamburger
(function () {
  // Highlight current page in nav
  const path = window.location.pathname;
  document.querySelectorAll('.nav__links a').forEach(link => {
    const href = link.getAttribute('href');
    // Match if the current path ends with the link href (handles base path differences)
    if (href && (path.endsWith(href) || path.endsWith(href.replace('index.html', '')))) {
      link.setAttribute('aria-current', 'page');
    }
  });

  // Mobile hamburger toggle
  const btn = document.querySelector('.nav__hamburger');
  const links = document.querySelector('.nav__links');
  if (btn && links) {
    btn.addEventListener('click', () => {
      links.classList.toggle('open');
      btn.setAttribute('aria-expanded', links.classList.contains('open'));
    });
    // Close on outside click
    document.addEventListener('click', (e) => {
      if (!btn.contains(e.target) && !links.contains(e.target)) {
        links.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');
      }
    });
  }
})();
