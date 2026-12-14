import { icons } from '../utils/icons.js';
import { escapeHtml } from '../utils/format.js';
import { store } from '../store.js';
import { router } from '../router.js';
import { supabase, isSupabaseConfigured } from '../supabase-config.js';

export function showToast(message) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3000);
}

let activeModalCleanup = null;

function runModalCleanup() {
  if (typeof activeModalCleanup === 'function') {
    const cleanup = activeModalCleanup;
    activeModalCleanup = null;
    try {
      cleanup();
    } catch {
      // ignora erro de limpeza do modal anterior
    }
  }
}

export function openModal({ title, bodyHtml, onMount, onClose }) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  runModalCleanup();
  activeModalCleanup = typeof onClose === 'function' ? onClose : null;
  root.innerHTML = `
    <div class="modal-sheet" role="dialog" aria-modal="true">
      <div class="modal-header">
        <h2 class="modal-title"></h2>
        <button type="button" class="modal-close" data-close-modal aria-label="Fechar">
          ${icons.close}
        </button>
      </div>
      <div class="modal-body">${bodyHtml ?? ''}</div>
    </div>
  `;
  const titleEl = root.querySelector('.modal-title');
  if (titleEl) {
    titleEl.textContent = String(title ?? '');
  }
  root.classList.add('is-open');
  root.setAttribute('aria-hidden', 'false');

  root.onclick = (e) => {
    if (e.target === root || e.target.closest('[data-close-modal]')) {
      closeModal();
    }
  };

  if (typeof onMount === 'function') {
    onMount(root, closeModal);
  }
}

export function closeModal() {
  runModalCleanup();
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.classList.remove('is-open');
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = '';
}

function getMobileNavItems(perfil) {
  if (perfil === 'admin') {
    return [
      { id: 'admin-dashboard', label: 'Início', icon: icons.home },
      { id: 'mediuns', label: 'Médiuns', icon: icons.users },
      { id: 'fila-gira', label: 'Fila', icon: icons.queue },
      { id: 'menu', label: 'Menu', icon: icons.menu }
    ];
  }
  return [
    { id: 'medium-home', label: 'Início', icon: icons.home },
    { id: 'apostila', label: 'Apostila', icon: icons.book },
    { id: 'fee-details', label: 'Mensalidades', icon: icons.card },
    { id: 'menu', label: 'Menu', icon: icons.menu }
  ];
}

function getSidebarNavItems(perfil) {
  if (perfil === 'admin') {
    return [
      { id: 'admin-dashboard', label: 'Painel Inicial', icon: icons.home, group: 'Visão geral' },
      { id: 'mediuns', label: 'Médiuns & Barcos', icon: icons.users, group: 'Gestão da Casa' },
      { id: 'fila-gira', label: 'Fila & Cambono', icon: icons.queue, group: 'Gestão da Casa' },
      { id: 'fee-details', label: 'Mensalidades & Pix', icon: icons.card, group: 'Gestão da Casa' },
      { id: 'apostila', label: 'Apostila Digital', icon: icons.book, group: 'Gestão da Casa' },
      { id: 'calendar', label: 'Calendário da Casa', icon: icons.calendar, group: 'Gestão da Casa' },
      { id: 'comunicados', label: 'Comunicados', icon: icons.megaphone, group: 'Gestão da Casa' },
      { id: 'direcao', label: 'Canal da Direção', icon: icons.message, group: 'Gestão da Casa' },
      { id: 'reports', label: 'Relatórios', icon: icons.chart, group: 'Relatórios' },
      { id: 'profile', label: 'Meu Perfil', icon: icons.user, group: 'Conta' }
    ];
  }
  return [
    { id: 'medium-home', label: 'Início', icon: icons.home, group: 'Visão geral' },
    { id: 'fee-details', label: 'Minha Mensalidade', icon: icons.card, group: 'Minha Casa' },
    { id: 'apostila', label: 'Apostila Digital', icon: icons.book, group: 'Minha Casa' },
    { id: 'calendar', label: 'Calendário da Casa', icon: icons.calendar, group: 'Minha Casa' },
    { id: 'comunicados', label: 'Comunicados', icon: icons.megaphone, group: 'Minha Casa' },
    { id: 'direcao', label: 'Falar com a Direção', icon: icons.message, group: 'Minha Casa' },
    { id: 'profile', label: 'Meu Perfil', icon: icons.user, group: 'Conta' }
  ];
}

const ROUTE_TITLES = {
  'admin-dashboard': 'Painel Administrativo',
  'medium-home': 'Início do Médium',
  'fee-details': 'Detalhes da Mensalidade',
  'fila-gira': 'Fila de Consulentes & Cambono',
  calendar: 'Calendário da Casa',
  mediuns: 'Médiuns, Obrigações e Barcos',
  apostila: 'Apostila Digital Protegida',
  comunicados: 'Comunicados',
  direcao: 'Canal com a Direção',
  profile: 'Meu Perfil',
  reports: 'Relatórios Financeiros',
  menu: 'Menu da Casa'
};

export function renderWaveFooter(extraClass = '') {
  return `
    <div class="tupta-wave-footer ${extraClass}" aria-hidden="true">
      <img src="./assets/logo-tupta.svg" alt="" class="tupta-wave-emblem" />
      <svg class="tupta-wave-svg" viewBox="0 0 430 34" preserveAspectRatio="none">
        <path d="M0 18 Q 105 34, 215 16 T 430 14 L 430 34 L 0 34 Z" fill="#D4A338" opacity="0.92" />
        <path d="M0 24 Q 115 8, 225 22 T 430 20 L 430 34 L 0 34 Z" fill="#1E4D8C" />
      </svg>
    </div>
  `;
}

export function renderAppShell({ route, contentHtml, showBack = false }) {
  const user = store.state.user;
  const mobileNavItems = getMobileNavItems(user.perfil);
  const sidebarNavItems = getSidebarNavItems(user.perfil);
  const nextRoleLabel = user.perfil === 'admin' ? 'Ver como Médium' : 'Ver como Administração';
  const pageTitle = ROUTE_TITLES[route] || 'TUPTA';
  const configured = isSupabaseConfigured();
  const isMobileMenuActive =
    route === 'menu' ||
    !mobileNavItems.some((item) => item.id !== 'menu' && item.id === route);

  return `
    <div class="demo-ribbon">
      <span>${configured ? 'Supabase Conectado' : 'Modo Demonstração Local'} · Perfil: <strong>${user.perfil === 'admin' ? 'Administração' : 'Médium'}</strong> (${user.status === 'inativo' ? 'Inativo' : 'Ativo'})</span>
      ${
        !configured
          ? `<button type="button" data-action="switch-demo-role">${nextRoleLabel}</button>`
          : ''
      }
    </div>

    <div class="app-body-layout">
      <aside class="app-sidebar" aria-label="Menu lateral">
        <div class="sidebar-brand">
          <img src="./assets/logo-tupta.svg" alt="Brasão TUPTA" />
          <div>
            <div class="sidebar-brand-title">TUPTA</div>
            <div class="sidebar-brand-sub">Tenda de Umbanda Pai Tomé das Almas</div>
          </div>
        </div>

        <nav class="sidebar-nav">
          ${sidebarNavItems
            .map((item, index) => `
            ${item.group !== sidebarNavItems[index - 1]?.group ? `<span class="sidebar-nav-group">${item.group}</span>` : ''}
            <button type="button" class="sidebar-link ${route === item.id ? 'is-active' : ''}" data-nav="${item.id}" ${route === item.id ? 'aria-current="page"' : ''}>
              <span>${item.icon}</span>
              <span>${item.label}</span>
            </button>
          `)
            .join('')}
        </nav>

        <div class="sidebar-user-box">
          <div class="sidebar-user-meta">
            <span class="avatar-circle">${escapeHtml((user.nome || 'T').charAt(0))}</span>
            <div class="sidebar-user-copy">
              <div class="sidebar-user-name">${escapeHtml(user.nome)}</div>
              <div class="sidebar-user-role">${escapeHtml(user.funcaoCasa)}</div>
            </div>
          </div>
          <button type="button" class="btn-secondary sidebar-logout" data-action="logout">Sair</button>
        </div>

        ${renderWaveFooter('sidebar-wave')}
      </aside>

      <div class="app-content-column">
        <header class="app-header">
          <div class="header-left">
            <button type="button" class="header-btn ${showBack ? '' : 'header-menu-trigger'}" data-action="${showBack ? 'go-back' : 'open-menu'}" aria-label="${showBack ? 'Voltar' : 'Menu'}">
              ${showBack ? icons.back : icons.menu}
            </button>
            <span class="header-desktop-title">${pageTitle}</span>
          </div>

          <div class="header-brand" aria-hidden="true">
            <img src="./assets/logo-tupta.svg" alt="Brasão TUPTA" />
            <span>TUPTA</span>
          </div>

          <button type="button" class="header-btn" data-action="open-notifications" aria-label="Notificações">
            ${icons.bell}
            <span class="notif-dot"></span>
          </button>
        </header>

        <main class="app-main">
          ${contentHtml}
          ${renderWaveFooter()}
        </main>
      </div>
    </div>

    <nav class="bottom-nav" aria-label="Navegação principal">
      ${mobileNavItems
        .map(
          (item) => `
        <button type="button" class="nav-item ${(item.id === 'menu' ? isMobileMenuActive : route === item.id) ? 'is-active' : ''}" data-nav="${item.id}" ${(item.id === 'menu' ? isMobileMenuActive : route === item.id) ? 'aria-current="page"' : ''}>
          <span class="nav-icon-wrap">${item.icon}</span>
          <span>${item.label}</span>
        </button>
      `
        )
        .join('')}
    </nav>
  `;
}

export function bindShellEvents(container) {
  container.querySelector('[data-action="go-back"]')?.addEventListener('click', () => router.back());

  container.querySelector('[data-action="open-menu"]')?.addEventListener('click', () => {
    router.navigate('menu');
  });

  container.querySelector('[data-action="logout"]')?.addEventListener('click', async () => {
    if (isSupabaseConfigured() && supabase) {
      await supabase.auth.signOut().catch(() => null);
    }
    store.logout();
    router.navigate('public-area', { resetHistory: true });
    showToast('Sessão encerrada.');
  });

  container.querySelector('[data-action="switch-demo-role"]')?.addEventListener('click', () => {
    const next = store.state.user?.perfil === 'admin' ? 'medium' : 'admin';
    store.loginAs(next);
    router.navigate(next === 'admin' ? 'admin-dashboard' : 'medium-home', { resetHistory: true });
    showToast(`Alternado para perfil ${next === 'admin' ? 'Administração' : 'Médium'}.`);
  });

  container.querySelector('[data-action="open-notifications"]')?.addEventListener('click', () => {
    const isActive = store.isActiveUser();
    const comunicados = store.state.comunicados.filter(
      (c) => (c.visibilidade || 'mediuns') === 'publico' || isActive
    );
    openModal({
      title: 'Notificações da Casa',
      bodyHtml: `
        <div class="list-stack">
          ${
            comunicados.length > 0
              ? comunicados
                  .map(
                    (c) => `
            <div class="card-soft">
              <strong>${escapeHtml(c.titulo)}</strong>
              <p class="notification-copy">${escapeHtml(c.resumo)}</p>
            </div>
          `
                  )
                  .join('')
              : `<div class="empty-state-box">Nenhuma notificação disponível.</div>`
          }
        </div>
      `
    });
  });

  container.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      router.navigate(btn.dataset.nav, { resetHistory: true });
    });
  });
}
