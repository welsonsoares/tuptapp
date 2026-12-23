import { store } from './store.js';
import { router } from './router.js';
import { supabase, initializeSupabase, isSupabaseConfigured } from './supabase-config.js';
import { supabaseService } from './services/supabase.service.js';
import { renderAppShell, bindShellEvents, openModal, showToast, enhanceForms } from './components/shell.js';
import {
  renderLoginView,
  bindLoginEvents,
  renderResetPasswordView,
  bindResetPasswordEvents,
  setAuthNotice
} from './views/auth.view.js';
import { renderPublicView, bindPublicEvents } from './views/public.view.js';
import { renderAdminDashboardView, bindAdminDashboardEvents } from './views/admin-dashboard.view.js';
import { renderMediumHomeView, bindMediumHomeEvents } from './views/medium-home.view.js';
import { renderMediumBandView, bindMediumBandEvents } from './views/medium-band.view.js';
import { renderFeeDetailsView, bindFeeDetailsEvents } from './views/fee-details.view.js';
import { renderCalendarView, bindCalendarEvents } from './views/calendar.view.js';
import { renderMediunsView, bindMediunsEvents } from './views/mediuns.view.js';
import { renderFilaGiraView, bindFilaGiraEvents } from './views/fila-gira.view.js';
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

function navigateToResetPasswordScreen() {
  if (router.current === 'reset-password') {
    renderScreen('reset-password');
    return;
  }
  router.navigate('reset-password', { resetHistory: true });
}

function openPasswordRecoveryModal() {
  openModal({
    title: 'Definir Nova Senha',
    bodyHtml: `
      <form id="recovery-password-form" class="login-form">
        <p style="margin:0;font-size:0.86rem;color:var(--text-secondary)">
          Digite sua nova senha de acesso ao TUPTA.
        </p>
        <div class="input-box">
          <input id="new-recovery-pass" type="password" minlength="6" placeholder="Nova senha (mínimo 6 caracteres)" required />
        </div>
        <button type="submit" class="btn-primary btn-primary--centered">Salvar Nova Senha</button>
      </form>
    `,
    onMount: (root, close) => {
      root.querySelector('#recovery-password-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const password = root.querySelector('#new-recovery-pass').value;
        const client = (await initializeSupabase().catch(() => null)) || supabase;
        if (!client) {
          close();
          showToast('Serviço de autenticação indisponível.');
          return;
        }
        const { error } = await client.auth.updateUser({ password });
        close();
        if (error) {
          showToast(`Erro ao atualizar senha: ${error.message}`);
        } else {
          showToast('Senha atualizada com sucesso!');
        }
      });
    }
  });
}

function renderScreen(route) {
  cleanupApostilaProtection();

  if (route === 'public-area') {
    appRoot.innerHTML = renderPublicView();
    bindPublicEvents(appRoot);
    enhanceForms(appRoot);
    return;
  }

  if (route === 'fila-gira' && !store.state.user) {
    appRoot.innerHTML = renderFilaGiraView();
    bindFilaGiraEvents(appRoot);
    enhanceForms(appRoot);
    return;
  }

  // REGRA CRÍTICA (TUPTA-04): Usuário inativo nunca entra em rota restrita
  if (store.state.user && store.state.user.status === 'inativo') {
    store.signOutSupabase();
    setAuthNotice('Seu acesso está temporariamente inativo. Procure a direção do TUPTA.');
    appRoot.innerHTML = renderLoginView();
    bindLoginEvents(appRoot);
    enhanceForms(appRoot);
    return;
  }

  if (route === 'reset-password') {
    appRoot.innerHTML = renderResetPasswordView();
    bindResetPasswordEvents(appRoot);
    enhanceForms(appRoot);
    return;
  }

  if (!store.state.user || route === 'login') {
    appRoot.innerHTML = renderLoginView();
    bindLoginEvents(appRoot);
    enhanceForms(appRoot);
    return;
  }

  let contentHtml = '';
  let showBack = false;
  let bindView = null;

  if (route === 'admin-dashboard' && store.state.user.perfil !== 'admin') {
    route = 'medium-home';
    router.current = 'medium-home';
  }

  switch (route) {
    case 'admin-dashboard':
      contentHtml = renderAdminDashboardView();
      bindView = bindAdminDashboardEvents;
      break;
    case 'medium-home':
      contentHtml = renderMediumHomeView();
      bindView = bindMediumHomeEvents;
      break;
    case 'medium-band':
      contentHtml = renderMediumBandView();
      showBack = true;
      bindView = bindMediumBandEvents;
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
    case 'fila-gira':
      contentHtml = renderFilaGiraView();
      showBack = true;
      bindView = bindFilaGiraEvents;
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
  enhanceForms(appRoot);
}

async function bootstrap() {
  if (isSupabaseConfigured()) {
    router.current = 'public-area';
    router.history = [];
    router.onRender = renderScreen;
    renderScreen('public-area');

    try {
      const client = await initializeSupabase();
      client.auth.onAuthStateChange(async (event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          navigateToResetPasswordScreen();
        } else if (event === 'SIGNED_OUT') {
          store.logout();
          router.navigate('public-area', { resetHistory: true });
        } else if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session?.user) {
          try {
            const res = await store.loadSessionFromSupabase();
            if (res.status === 'authenticated') {
              await supabaseService.syncAuthenticatedData();
              router.navigate(
                res.profile?.role === 'admin' ? 'admin-dashboard' : 'medium-home',
                { resetHistory: true }
              );
            } else if (res.status === 'inactive') {
              setAuthNotice(res.message);
              router.navigate('login', { resetHistory: true });
            }
          } catch (err) {
            console.warn('Erro ao sincronizar sessão SIGNED_IN:', err);
          }
        }
      });

      const sessionRes = await store.loadSessionFromSupabase();
      if (sessionRes.status === 'inactive') {
        setAuthNotice(sessionRes.message);
      }

      router.init(renderScreen);

      const syncPromise = store.state.user
        ? supabaseService.syncAuthenticatedData()
        : supabaseService.syncPublicData();
      syncPromise
        .then(() => {
          if (store.state.user) {
            store.executarVerificacaoLembretesAutomaticos();
          }
          router.render();
        })
        .catch((err) => {
          console.warn('Erro ao sincronizar dados iniciais do Supabase:', err);
          router.render();
        });
    } catch (err) {
      console.warn('Erro ao inicializar sessão Supabase:', err);
      router.current = 'public-area';
      router.history = [];
      router.onRender = renderScreen;
      router.render();
      showToast('Não foi possível conectar ao serviço de autenticação. Tente novamente.');
    }
  } else {
    router.init(renderScreen);
  }

  if (store.state.user && !isSupabaseConfigured()) {
    store.executarVerificacaoLembretesAutomaticos();
  }
  if (
    window.location.hash.includes('type=recovery') ||
    window.location.search.includes('type=recovery')
  ) {
    navigateToResetPasswordScreen();
  }
}

bootstrap();
