(() => {
  const entries = [
    ['index.html', '⌂', 'Inicio'],
    ['live.html', '●', 'Live'],
    ['index.html#composer', '+', 'Publicar'],
    ['stories.html', '◉', 'Historias'],
    ['profile.html', '☺', 'Perfil']
  ];
  const currentPage = location.pathname.split('/').pop() || 'index.html';
  const nav = document.createElement('nav');
  nav.className = 'bottom-nav';
  nav.setAttribute('aria-label', 'Navegación principal');

  entries.forEach(([href, icon, label]) => {
    const link = document.createElement('a');
    link.href = href;
    if (href.split('#')[0] === currentPage && label !== 'Publicar') {
      link.setAttribute('aria-current', 'page');
    }
    const glyph = document.createElement('span');
    glyph.className = 'nav-icon';
    glyph.setAttribute('aria-hidden', 'true');
    glyph.textContent = icon;
    const text = document.createElement('span');
    text.textContent = label;
    link.append(glyph, text);
    nav.append(link);
  });

  document.body.append(nav);
  document.body.classList.add('has-bottom-nav');

  const auth = document.getElementById('auth');
  const app = document.getElementById('app');
  const syncAuthVisibility = () => {
    const signedOut = auth && !auth.classList.contains('hidden');
    nav.classList.toggle('is-hidden', Boolean(signedOut));
  };
  if (auth && app) {
    new MutationObserver(syncAuthVisibility).observe(auth, { attributes: true, attributeFilter: ['class'] });
    syncAuthVisibility();
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('#usersbody button.btn.danger');
    if (!button || button.textContent.trim() !== 'Bloquear') return;
    if (!window.confirm('¿Confirmas que quieres bloquear esta cuenta?')) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  let installPrompt;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    const header = document.querySelector('header');
    if (!header || header.querySelector('.install-button')) return;
    const button = document.createElement('button');
    button.className = 'install-button';
    button.type = 'button';
    button.textContent = 'Instalar';
    button.addEventListener('click', async () => {
      if (!installPrompt) return;
      await installPrompt.prompt();
      await installPrompt.userChoice;
      installPrompt = null;
      button.remove();
    });
    (header.querySelector('.actions') || header).append(button);
  });

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(error => {
        console.error('No se pudo registrar la aplicación sin conexión.', error);
      });
    }, { once: true });
  }
})();
