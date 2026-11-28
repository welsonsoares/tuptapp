import { icons } from '../utils/icons.js';
import { escapeHtml } from '../utils/format.js';
import { store } from '../store.js';
import { router } from '../router.js';
import { supabase, isSupabaseConfigured } from '../supabase-config.js';
import { supabaseService } from '../services/supabase.service.js';
import { openModal, showToast } from '../components/shell.js';

let authNotice = '';

export function setAuthNotice(msg) {
  authNotice = msg || '';
}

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

          <div id="login-alert-box" class="card-soft" style="width:100%;margin-bottom:14px;border-left:4px solid var(--danger);background:var(--danger-bg);color:var(--danger);font-size:0.84rem;font-weight:700;display:${authNotice ? 'block' : 'none'}">
            ${escapeHtml(authNotice)}
          </div>

          <form id="login-form" class="login-form">
            <div class="input-group">
              <label for="login-user" class="sr-only">E-mail</label>
              <div class="input-box">
                <span class="input-icon">${icons.user}</span>
                <input id="login-user" type="${configured ? 'email' : 'text'}" placeholder="${configured ? 'E-mail cadastrado' : 'Usuário ou e-mail'}" autocomplete="username" required />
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
            <p>Entrar em Modo Demo (Supabase não configurado)</p>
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
  const alertBox = container.querySelector('#login-alert-box');

  const showAlert = (msg) => {
    authNotice = msg || '';
    if (!alertBox) return;
    if (msg) {
      alertBox.textContent = msg;
      alertBox.style.display = 'block';
    } else {
      alertBox.textContent = '';
      alertBox.style.display = 'none';
    }
  };

  toggleBtn?.addEventListener('click', () => {
    const isPass = passInput.type === 'password';
    passInput.type = isPass ? 'text' : 'password';
    toggleBtn.innerHTML = isPass ? icons.eyeOff : icons.eye;
  });

  container.querySelector('#btn-public-area')?.addEventListener('click', async () => {
    showAlert('');
    if (isSupabaseConfigured()) {
      await supabaseService.syncPublicData();
    }
    router.navigate('public-area');
  });

  container.querySelector('#login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAlert('');
    const email = container.querySelector('#login-user').value.trim();
    const password = container.querySelector('#login-pass').value;
    const submitBtn = container.querySelector('#btn-login-submit');

    if (isSupabaseConfigured() && supabase) {
      submitBtn.disabled = true;
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });

      if (error || !data?.user) {
        submitBtn.disabled = false;
        const msg = error?.message?.includes('Invalid login credentials')
          ? 'E-mail ou senha incorretos.'
          : error?.message || 'Não foi possível entrar.';
        showAlert(msg);
        showToast(msg);
        return;
      }

      const { data: profile, error: profError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .single();

      if (profError || !profile) {
        await supabase.auth.signOut().catch(() => null);
        store.logout();
        submitBtn.disabled = false;
        showAlert('Perfil não encontrado. Procure a direção do TUPTA.');
        return;
      }

      // REGRA CRÍTICA (TUPTA-04): Bloqueio imediato de usuário inativo
      if (profile.status === 'inativo') {
        await supabase.auth.signOut().catch(() => null);
        store.logout();
        submitBtn.disabled = false;
        const inactiveMsg = 'Seu acesso está temporariamente inativo. Procure a direção do TUPTA.';
        showAlert(inactiveMsg);
        showToast(inactiveMsg);
        return;
      }

      store.setUserFromProfile(profile);
      await supabaseService.syncAuthenticatedData();
      submitBtn.disabled = false;

      if (profile.role === 'admin') {
        router.navigate('admin-dashboard', { resetHistory: true });
      } else if (profile.role === 'medium' || profile.role === 'pre_medium') {
        router.navigate('medium-home', { resetHistory: true });
      } else {
        router.navigate('public-area', { resetHistory: true });
        showToast('Acesso como Consulente direcionado à Área Aberta.');
        return;
      }

      showToast(`Bem-vindo(a), ${profile.nome}!`);
      return;
    }

    const perfil = email.toLowerCase().includes('admin') ? 'admin' : 'medium';
    store.loginAs(perfil);
    router.navigate(perfil === 'admin' ? 'admin-dashboard' : 'medium-home', { resetHistory: true });
    showToast('Bem-vindo(a) ao TUPTA!');
  });

  container.querySelectorAll('[data-demo-login]').forEach((btn) => {
    btn.addEventListener('click', () => {
      showAlert('');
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
            Informe o e-mail cadastrado para enviarmos o link de redefinição de senha.
          </p>
          <div class="input-box">
            <span class="input-icon">${icons.user}</span>
            <input type="email" id="forgot-email" placeholder="seuemail@exemplo.com" required />
          </div>
          <button type="submit" class="btn-primary btn-primary--centered">Enviar link de recuperação</button>
        </form>
      `,
      onMount: (root, close) => {
        root.querySelector('#forgot-form')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const email = root.querySelector('#forgot-email').value.trim();

          if (isSupabaseConfigured() && supabase) {
            const { error } = await supabase.auth.resetPasswordForEmail(email, {
              redirectTo: window.location.origin
            });
            close();
            if (error) {
              showToast(`Erro ao enviar: ${error.message}`);
            } else {
              showToast('Link de recuperação enviado para o seu e-mail!');
            }
            return;
          }

          close();
          showToast('Solicitação registrada (modo demonstração local).');
        });
      }
    });
  });
}
