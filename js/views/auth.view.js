import { icons } from '../utils/icons.js';
import { escapeHtml } from '../utils/format.js';
import { store } from '../store.js';
import { router } from '../router.js';
import { initializeSupabase, isSupabaseConfigured } from '../supabase-config.js';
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
          <h2 class="login-access-title">Acesso ao Sistema</h2>
          <div class="login-divider" aria-hidden="true"><span></span></div>

          <div id="login-alert-box" class="card-soft login-alert" ${authNotice ? '' : 'hidden'}>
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
              <span>${icons.usersGroup}</span>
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
      alertBox.hidden = false;
    } else {
      alertBox.textContent = '';
      alertBox.hidden = true;
    }
  };

  toggleBtn?.addEventListener('click', () => {
    const isPass = passInput.type === 'password';
    passInput.type = isPass ? 'text' : 'password';
    toggleBtn.innerHTML = isPass ? icons.eyeOff : icons.eye;
  });

  container.querySelector('#btn-public-area')?.addEventListener('click', async () => {
    showAlert('');
    router.navigate('public-area');
    if (isSupabaseConfigured()) {
      supabaseService.syncPublicData()
        .then(() => {
          if (router.current === 'public-area') router.render();
        })
        .catch((error) => {
          console.warn('Não foi possível atualizar a área pública:', error);
          showToast('Não foi possível atualizar os dados públicos agora.');
        });
    }
  });

  container.querySelector('#login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAlert('');
    const email = container.querySelector('#login-user').value.trim();
    const password = container.querySelector('#login-pass').value;
    const submitBtn = container.querySelector('#btn-login-submit');

    if (isSupabaseConfigured()) {
      submitBtn.disabled = true;
      let client;
      try {
        client = await initializeSupabase();
      } catch (error) {
        submitBtn.disabled = false;
        const msg = 'Não foi possível conectar ao serviço de autenticação. Tente novamente.';
        console.warn('Falha ao carregar o cliente Supabase para login:', error);
        showAlert(msg);
        showToast(msg);
        return;
      }

      if (!client) {
        submitBtn.disabled = false;
        showAlert('Serviço de autenticação indisponível.');
        return;
      }

      const { data, error } = await client.auth.signInWithPassword({ email, password });

      if (error || !data?.user) {
        submitBtn.disabled = false;
        const msg = error?.message?.includes('Invalid login credentials')
          ? 'E-mail ou senha incorretos.'
          : error?.message || 'Não foi possível entrar.';
        showAlert(msg);
        showToast(msg);
        return;
      }

      const { data: profile, error: profError } = await client
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .single();

      if (profError || !profile) {
        await client.auth.signOut().catch(() => null);
        store.logout();
        submitBtn.disabled = false;
        showAlert('Perfil não encontrado. Procure a direção do TUPTA.');
        return;
      }

      // REGRA CRÍTICA (TUPTA-04): Bloqueio imediato de usuário inativo
      if (profile.status === 'inativo') {
        await client.auth.signOut().catch(() => null);
        store.logout();
        submitBtn.disabled = false;
        const inactiveMsg = 'Seu acesso está temporariamente inativo. Procure a direção do TUPTA.';
        showAlert(inactiveMsg);
        showToast(inactiveMsg);
        return;
      }

      store.setUserFromProfile(profile);
      try {
        await supabaseService.syncAuthenticatedData();
      } catch (syncErr) {
        console.warn('Sincronização parcial no login:', syncErr);
      }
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
    const typedEmail = container.querySelector('#login-user')?.value?.trim() || '';
    if (typedEmail) setResetTargetEmail(typedEmail);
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

          if (isSupabaseConfigured()) {
            try {
              const client = await initializeSupabase();
              if (!client) throw new Error('Serviço de autenticação indisponível.');
              const { error } = await client.auth.resetPasswordForEmail(email, {
                redirectTo: window.location.origin
              });
              close();
              if (error) {
                showToast(`Erro ao enviar: ${error.message}`);
              } else {
                showToast('Link de recuperação enviado para o seu e-mail!');
              }
            } catch (error) {
              close();
              console.warn('Falha ao solicitar recuperação de senha:', error);
              showToast('Não foi possível enviar o link de recuperação. Tente novamente.');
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

let resetTargetEmail = '';

export function setResetTargetEmail(email) {
  resetTargetEmail = (email || '').trim();
}

export function renderResetPasswordView() {
  const configured = isSupabaseConfigured();
  const hasRecoveryHint =
    typeof window !== 'undefined' &&
    (window.location.hash.includes('type=recovery') ||
      window.location.hash.includes('access_token=') ||
      window.location.search.includes('code=') ||
      window.location.search.includes('type=recovery'));

  return `
    <div class="login-screen">
      <div class="login-card-shell">
        <div class="login-hero-top">
          <div class="login-hero-desktop-copy">
            <h2>Redefinir Senha</h2>
            <p>Defina uma nova senha de acesso para sua conta no TUPTAPP ou solicite um novo link de recuperação por e-mail.</p>
          </div>
        </div>

        <div class="login-body">
          <img src="./assets/logo-tupta.svg" alt="Brasão TUPTA" class="login-logo" />
          <h1 class="login-title">Redefinir Senha</h1>
          <p class="login-subtitle">Tenda de Umbanda<br />Pai Tomé das Almas</p>

          <div id="reset-alert-box" class="card-soft" style="width:100%;margin-bottom:14px;border-left:4px solid var(--brand-gold);font-size:0.84rem;display:none"></div>

          <form id="reset-password-form" class="login-form">
            <div class="input-group">
              <label for="reset-new-pass" class="input-label">Nova senha (mínimo 6 caracteres)</label>
              <div class="input-box">
                <span class="input-icon">${icons.lock}</span>
                <input id="reset-new-pass" type="password" minlength="6" placeholder="Digite a nova senha" autocomplete="new-password" required />
                <button type="button" id="toggle-reset-pass" class="input-icon" aria-label="Mostrar senha">
                  ${icons.eye}
                </button>
              </div>
            </div>

            <div class="input-group">
              <label for="reset-confirm-pass" class="input-label">Confirmar nova senha</label>
              <div class="input-box">
                <span class="input-icon">${icons.lock}</span>
                <input id="reset-confirm-pass" type="password" minlength="6" placeholder="Repita a nova senha" autocomplete="new-password" required />
              </div>
            </div>

            <button type="submit" class="btn-primary" id="btn-reset-submit">
              <span>Salvar Nova Senha</span>
              <span class="btn-arrow">${icons.arrowRight}</span>
            </button>
          </form>

          ${
            !hasRecoveryHint
              ? `
          <div class="card-soft" style="width:100%;margin-top:16px;text-align:left">
            <p style="margin:0 0 8px;font-size:0.8rem;color:var(--text-secondary)">
              <strong>Ainda não recebeu o link?</strong> Informe seu e-mail para enviar o link de redefinição:
            </p>
            <form id="request-reset-link-form" class="login-form" style="gap:8px">
              <div class="input-box">
                <span class="input-icon">${icons.user}</span>
                <input id="reset-request-email" type="email" value="${escapeHtml(resetTargetEmail)}" placeholder="seuemail@exemplo.com" required />
              </div>
              <button type="submit" class="btn-secondary" id="btn-send-reset-link">
                <span>${configured ? 'Enviar Link por E-mail' : 'Simular Envio (Demo)'}</span>
              </button>
            </form>
          </div>
          `
              : ''
          }

          <div class="login-forgot" style="margin-top:14px">
            <button type="button" id="back-to-login-btn" class="btn-link">Voltar para o login</button>
          </div>
        </div>

        <div class="login-hero-bottom" aria-hidden="true"></div>
      </div>
    </div>
  `;
}

export function bindResetPasswordEvents(container) {
  const alertBox = container.querySelector('#reset-alert-box');
  const passInput = container.querySelector('#reset-new-pass');
  const confirmInput = container.querySelector('#reset-confirm-pass');
  const toggleBtn = container.querySelector('#toggle-reset-pass');

  const showResetAlert = (msg, isError = false) => {
    if (!alertBox) return;
    if (!msg) {
      alertBox.style.display = 'none';
      alertBox.textContent = '';
      return;
    }
    alertBox.textContent = msg;
    alertBox.style.display = 'block';
    alertBox.style.borderLeftColor = isError ? 'var(--danger)' : 'var(--brand-gold)';
    alertBox.style.background = isError ? 'var(--danger-bg)' : 'var(--surface-soft)';
    alertBox.style.color = isError ? 'var(--danger)' : 'var(--text-primary)';
  };

  toggleBtn?.addEventListener('click', () => {
    const nextType = passInput.type === 'password' ? 'text' : 'password';
    passInput.type = nextType;
    confirmInput.type = nextType;
    toggleBtn.innerHTML = nextType === 'password' ? icons.eye : icons.eyeOff;
  });

  container.querySelector('#back-to-login-btn')?.addEventListener('click', () => {
    router.navigate('login', { resetHistory: true });
  });

  container.querySelector('#request-reset-link-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = container.querySelector('#reset-request-email').value.trim();
    resetTargetEmail = email;
    const redirectTo = typeof window !== 'undefined' ? window.location.href.split('#')[0].split('?')[0] : undefined;

    if (isSupabaseConfigured()) {
      let client;
      try {
        client = await initializeSupabase();
      } catch (error) {
        console.warn('Falha ao carregar o cliente Supabase para recuperação:', error);
        showResetAlert('Não foi possível conectar ao serviço de autenticação. Tente novamente.', true);
        return;
      }
      if (!client) {
        showResetAlert('Serviço de autenticação indisponível.', true);
        return;
      }

      const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) {
        showResetAlert(`Erro ao enviar link: ${error.message}`, true);
        showToast(`Erro ao enviar: ${error.message}`);
        return;
      }
      showResetAlert(`Link de redefinição enviado para ${email}. Abra o link no e-mail para concluir.`, false);
      showToast('Link de recuperação enviado para o seu e-mail!');
      return;
    }

    showResetAlert(`Solicitação registrada para ${email} (modo demonstração local).`, false);
    showToast('Link de recuperação simulado (modo demo).');
  });

  container.querySelector('#reset-password-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const novaSenha = passInput.value;
    const confirmaSenha = confirmInput.value;

    if (novaSenha.length < 6) {
      showResetAlert('A nova senha deve ter pelo menos 6 caracteres.', true);
      return;
    }
    if (novaSenha !== confirmaSenha) {
      showResetAlert('A confirmação de senha não confere.', true);
      return;
    }

    const submitBtn = container.querySelector('#btn-reset-submit');
    if (submitBtn) submitBtn.disabled = true;

    if (isSupabaseConfigured()) {
      let client;
      try {
        client = await initializeSupabase();
      } catch (error) {
        if (submitBtn) submitBtn.disabled = false;
        console.warn('Falha ao carregar o cliente Supabase para redefinição:', error);
        showResetAlert('Não foi possível conectar ao serviço de autenticação. Tente novamente.', true);
        return;
      }
      if (!client) {
        if (submitBtn) submitBtn.disabled = false;
        showResetAlert('Serviço de autenticação indisponível.', true);
        return;
      }

      const { error } = await client.auth.updateUser({ password: novaSenha });
      if (submitBtn) submitBtn.disabled = false;
      if (error) {
        showResetAlert(`Não foi possível atualizar a senha: ${error.message}`, true);
        showToast(`Erro ao redefinir senha: ${error.message}`);
        return;
      }
      if (window.location.hash) {
        try {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        } catch {
          // ignora
        }
      }
      showToast('Senha redefinida com sucesso! Faça login com a nova senha.');
      router.navigate('login', { resetHistory: true });
      return;
    }

    if (submitBtn) submitBtn.disabled = false;
    showToast('Senha atualizada no modo demonstração!');
    router.navigate('login', { resetHistory: true });
  });
}
