import { store } from './store.js';
import { router } from './router.js';
import { isSupabaseConfigured } from './supabase-config.js';
import { supabaseService } from './services/supabase.service.js';
import { renderAppShell, bindShellEvents } from './components/shell.js';
import { renderLoginView, bindLoginEvents } from './views/auth.view.js';
import { renderPublicView, bindPublicEvents } from './views/public.view.js';
import { renderAdminDashboardView, bindAdminDashboardEvents } from './views/admin-dashboard.view.js';
import { renderMediumHomeView, bindMediumHomeEvents } from './views/medium-home.view.js';
import { renderFeeDetailsView, bindFeeDetailsEvents } from './views/fee-details.view.js';
import { renderCalendarView, bindCalendarEvents } from './views/calendar.view.js';
import { renderMediunsView, bindMediunsEvents } from './views/mediuns.view.js';
import {
  renderApostilaView,
  bindApostilaEvents,
  cleanupApostilaProtection
} from './views/apostila.view.js';
import {
  renderComunicadosView,
  renderProfileView,
  renderDirecaoView,
  renderReportsPlaceholderView,
  renderMenuView,
  bindSecondaryEvents
} from './views/secondary.view.js';

const appRoot = document.getElementById('app');

function renderScreen(route) {
  cleanupApostilaProtection();

  if (route === 'public-area') {
    appRoot.innerHTML = renderPublicView();
    bindPublicEvents(appRoot);
    return;
  }

  if (!store.state.user || route === 'login') {
    appRoot.innerHTML = renderLoginView();
    bindLoginEvents(appRoot);
    return;
  }

  let contentHtml = '';
  let showBack = false;
  let bindView = null;

  switch (route) {
    case 'admin-dashboard':
      contentHtml = renderAdminDashboardView();
      bindView = bindAdminDashboardEvents;
      break;
    case 'medium-home':
      contentHtml = renderMediumHomeView();
      bindView = bindMediumHomeEvents;
      break;
    case 'fee-details':
      contentHtml = renderFeeDetailsView();
      showBack = true;
      bindView = bindFeeDetailsEvents;
      break;
    case 'calendar':
      contentHtml = renderCalendarView();
      showBack = true;
      bindView = bindCalendarEvents;
      break;
    case 'mediuns':
      contentHtml = renderMediunsView();
      showBack = true;
      bindView = bindMediunsEvents;
      break;
    case 'apostila':
      contentHtml = renderApostilaView();
      showBack = true;
      bindView = bindApostilaEvents;
      break;
    case 'comunicados':
      contentHtml = renderComunicadosView();
      showBack = true;
      bindView = bindSecondaryEvents;
      break;
    case 'direcao':
      contentHtml = renderDirecaoView();
      showBack = true;
      bindView = bindSecondaryEvents;
      break;
    case 'profile':
      contentHtml = renderProfileView();
      showBack = true;
      bindView = bindSecondaryEvents;
      break;
    case 'reports':
      contentHtml = renderReportsPlaceholderView();
      showBack = true;
      bindView = bindSecondaryEvents;
      break;
    case 'menu':
      contentHtml = renderMenuView();
      showBack = true;
      bindView = bindSecondaryEvents;
      break;
    default:
      contentHtml =
        store.state.user.perfil === 'admin' ? renderAdminDashboardView() : renderMediumHomeView();
      bindView =
        store.state.user.perfil === 'admin' ? bindAdminDashboardEvents : bindMediumHomeEvents;
      break;
  }

  appRoot.innerHTML = renderAppShell({ route, contentHtml, showBack });
  bindShellEvents(appRoot);
  if (typeof bindView === 'function') {
    bindView(appRoot);
  }
}

async function bootstrap() {
  if (isSupabaseConfigured()) {
    try {
      const profile = await supabaseService.initSession();
      if (!profile) {
        await supabaseService.syncPublicData();
      }
    } catch (err) {
      console.warn('Erro ao inicializar sessão Supabase:', err);
    }
  }
  router.init(renderScreen);
}

bootstrap();
