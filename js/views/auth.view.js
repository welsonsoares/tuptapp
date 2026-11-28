import { icons } from '../utils/icons.js';
import { store } from '../store.js';
import { router } from '../router.js';
import { isSupabaseConfigured } from '../supabase-config.js';
import { supabaseService } from '../services/supabase.service.js';
import { openModal, showToast } from '../components/shell.js';

export function renderLoginView() {
  const configured = isSupabaseConfigured();

  return `
    <div class="login-screen">
      <div class="login-card-shell">
        <div class="login-hero-top">
          <div class="login-hero-desktop-copy">
            <h2>Axé e Organização</h2>
            <p>Acompanhe mensalidades, calendário de giras, apostila digital, obrigações e comunicados da Tenda de Umbanda Pai Tomé das Almas em qualquer dispositivo.</p>
          </div>
        </div>

        <div class="login-body">
          <img src="./assets/logo-tupta.svg" alt="Brasão TUPTA" class="login-logo" />
          <h1 class="login-title">TUPTA</h1>
          <p class="login-subtitle">Tenda de Umbanda<br />Pai Tomé das Almas</p>

          <form id="login-form" class="login-form">
            <div class="input-group">
              <label for="login-user" class="sr-only">Usuário ou e-mail</label>
              <div class="input-box">
                <span class="input-icon">${icons.user}</span>
                <input id="login-user" type="text" placeholder="Usuário ou e-mail" autocomplete="username" required />
              </div>
            </div>

            <div class="input-group">
              <label for="login-pass" class="sr-only">Senha</label>
              <div class="input-box">
                <span class="input-icon">${icons.lock}</span>
                <input id="login-pass" type="password" placeholder="Senha" autocomplete="current-password" required />
                <button type="button" id="toggle-pass-btn" class="input-icon" aria-label="Mostrar senha">
                  ${icons.eye}
                </button>
              </div>
            </div>

            <button type="submit" class="btn-primary" id="btn-login-submit">
              <span>Entrar</span>
              <span class="btn-arrow">${icons.arrowRight}</span>
            </button>

            <div class="login-forgot">
              <button type="button" id="forgot-pass-btn" class="btn-link">Esqueci minha senha</button>
            </div>
          </form>

          <div class="login-public-cta">
            <button type="button" id="btn-public-area" class="btn-secondary">
              <span>${icons.sparkles}</span>
              <span>Acesso Consulente / Visitante (Área Aberta)</span>
            </button>
          </div>

          ${
            !configured
              ? `
          <div class="login-demo-box">
            <p>Acesso rápido de demonstração (Fallback local sem Supabase)</p>
            <div class="login-demo-actions">
              <button type="button" class="btn-secondary" data-demo-login="admin">Administração</button>
              <button type="button" class="btn-secondary" data-demo-login="medium">Médium</button>
            </div>
          </div>
          `
              : ''
          }
        </div>

        <div class="login-hero-bottom" aria-hidden="true"></div>
      </div>
    </div>
  `;
}

export function bindLoginEvents(container) {
  const passInput = container.querySelector('#login-pass');
  const toggleBtn = container.querySelector('#toggle-pass-btn');

  toggleBtn?.addEventListener('click', () => {
    const isPass = passInput.type === 'password';
    passInput.type = isPass ? 'text' : 'password';
    toggleBtn.innerHTML = isPass ? icons.eyeOff : icons.eye;
  });

  container.querySelector('#btn-public-area')?.addEventListener('click', async () => {
    if (isSupabaseConfigured()) {
      await supabaseService.syncPublicData();
    }
    router.navigate('public-area');
  });

  container.querySelector('#login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const userVal = container.querySelector('#login-user').value.trim();
    const passVal = container.querySelector('#login-pass').value;
    const submitBtn = container.querySelector('#btn-login-submit');

    if (isSupabaseConfigured()) {
      submitBtn.disabled = true;
      const res = await supabaseService.signIn(userVal, passVal);
      submitBtn.disabled = false;
      if (!res.ok) {
        showToast(`Não foi possível entrar: ${res.error}`);
        return;
      }
      const nextRoute = res.profile.role === 'admin' ? 'admin-dashboard' : 'medium-home';
      router.navigate(nextRoute, { resetHistory: true });
      showToast(`Bem-vindo(a), ${res.profile.nome}!`);
      return;
    }

    const perfil = userVal.toLowerCase().includes('admin') ? 'admin' : 'medium';
    store.loginAs(perfil);
    router.navigate(perfil === 'admin' ? 'admin-dashboard' : 'medium-home', { resetHistory: true });
    showToast('Bem-vindo(a) ao TUPTA!');
  });

  container.querySelectorAll('[data-demo-login]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const perfil = btn.dataset.demoLogin;
      store.loginAs(perfil);
      router.navigate(perfil === 'admin' ? 'admin-dashboard' : 'medium-home', { resetHistory: true });
    });
  });

  container.querySelector('#forgot-pass-btn')?.addEventListener('click', () => {
    openModal({
      title: 'Recuperar Senha',
      bodyHtml: `
        <form id="forgot-form" class="login-form">
          <p style="margin:0;font-size:0.88rem;color:var(--text-secondary)">
            Informe o e-mail cadastrado para enviarmos o link de redefinição via Supabase Auth.
          </p>
          <div class="input-box">
            <span class="input-icon">${icons.user}</span>
            <input type="email" id="forgot-email" placeholder="seuemail@exemplo.com" required />
          </div>
          <button type="submit" class="btn-primary btn-primary--centered">Enviar link</button>
        </form>
      `,
      onMount: (root, close) => {
        root.querySelector('#forgot-form')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const email = root.querySelector('#forgot-email').value.trim();
          const res = await supabaseService.resetPassword(email);
          close();
          if (res.ok) {
            showToast(
              res.demo
                ? 'Solicitação registrada (modo demonstração local).'
                : 'Link de recuperação enviado para o seu e-mail!'
            );
          } else {
            showToast(`Erro ao enviar: ${res.error}`);
          }
        });
      }
    });
  });
}
