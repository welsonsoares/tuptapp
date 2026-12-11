import { supabase, showToast } from './supabase.js';
import { renderDashboard } from './views/dashboard.js';
import { renderVisitantes } from './views/visitantes.js';
import { renderMembros } from './views/membros.js';
import { renderFinanceiro } from './views/financeiro.js';
import { renderBalancete } from './views/balancete.js';
import { renderApostilas } from './views/apostilas.js';
import { renderEscalas } from './views/escalas.js';

const state = {
  user: null,
  profile: null,
  currentView: 'visitantes'
};

const ROUTES = [
  { id: 'dashboard', label: 'Dashboard', roles: ['admin', 'tesoureiro', 'membro'] },
  { id: 'visitantes', label: 'Cadastro Visitante / Barco', roles: ['public', 'admin', 'membro'] },
  { id: 'membros', label: 'Membros & Aprovações', roles: ['admin'] },
  { id: 'financeiro', label: 'Mensalidades & Pix', roles: ['admin', 'tesoureiro', 'membro'] },
  { id: 'balancete', label: 'Balancete (TUPTA-20)', roles: ['admin', 'tesoureiro', 'membro'] },
  { id: 'apostilas', label: 'Biblioteca & Apostilas', roles: ['admin', 'membro'] },
  { id: 'escalas', label: 'Escalas & Diário', roles: ['admin', 'membro'] }
];

async function loadSession() {
  const { data: { session } } = await supabase.auth.getSession();
  state.user = session?.user || null;

  if (state.user) {
    const { data: profile } = await supabase
      .from('membros')
      .select('*')
      .eq('user_id', state.user.id)
      .single();
    state.profile = profile || { nome: state.user.email, role: 'membro' };
    if (state.currentView === 'visitantes') state.currentView = 'dashboard';
  } else {
    state.profile = { nome: 'Visitante Público', role: 'public' };
    state.currentView = 'visitantes';
  }
  renderShell();
  await navigate(state.currentView);
}

function renderShell() {
  const role = state.profile?.role || 'public';
  document.getElementById('user-role-tag').textContent = role;

  const nav = document.getElementById('main-nav');
  nav.innerHTML = ROUTES
    .filter((r) => r.roles.includes(role))
    .map((r) => `<button class="nav-btn ${state.currentView === r.id ? 'active' : ''}" data-view="${r.id}">${r.label}</button>`)
    .join('');

  nav.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.view));
  });

  const authBox = document.getElementById('auth-actions');
  if (state.user) {
    authBox.innerHTML = `
      <span style="font-size:0.85rem;margin-right:0.6rem;">${state.profile.nome}</span>
      <button id="btn-logout" class="nav-btn">Sair</button>
    `;
    document.getElementById('btn-logout').onclick = async () => {
      await supabase.auth.signOut();
      showToast('Sessão encerrada.');
      loadSession();
    };
  } else {
    authBox.innerHTML = `<button id="btn-login-modal" class="nav-btn">Acesso Membro / Admin</button>`;
    document.getElementById('btn-login-modal').onclick = renderLoginBox;
  }
}

function renderLoginBox() {
  const container = document.getElementById('view-container');
  container.innerHTML = `
    <div class="card" style="max-width:420px;margin:2rem auto;">
      <h2>Acesso Restrito — TUPTAPP</h2>
      <form id="login-form" style="display:flex;flex-direction:column;gap:0.85rem;margin-top:1rem;">
        <label>E-mail <input type="email" id="login-email" required /></label>
        <label>Senha <input type="password" id="login-pass" required /></label>
        <button type="submit" class="btn">Entrar</button>
      </form>
    </div>
  `;
  document.getElementById('login-form').onsubmit = async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-pass').value;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return showToast('Erro no login: ' + error.message);
    showToast('Bem-vindo ao TUPTAPP!');
    loadSession();
  };
}

export async function navigate(viewId) {
  state.currentView = viewId;
  renderShell();
  const container = document.getElementById('view-container');
  container.innerHTML = '<div class="card">Carregando módulo...</div>';

  switch (viewId) {
    case 'dashboard': return renderDashboard(container, state);
    case 'visitantes': return renderVisitantes(container, state);
    case 'membros': return renderMembros(container, state);
    case 'financeiro': return renderFinanceiro(container, state);
    case 'balancete': return renderBalancete(container, state);
    case 'apostilas': return renderApostilas(container, state);
    case 'escalas': return renderEscalas(container, state);
    default: return renderVisitantes(container, state);
  }
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

loadSession();
