import {
  getSupabaseClient,
  initializeSupabase,
  isSupabaseConfigured,
  createIsolatedAuthClient,
  SUPABASE_URL
} from '../supabase-config.js';

const PIX_RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
const PIX_RECEIPT_EXT_MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf'
};

export const PIX_RECEIPT_ALLOWED_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf'
]);

export function normalizePixReceiptMime(rawMime) {
  const clean = String(rawMime || '').split(';')[0].trim().toLowerCase();
  if (clean === 'image/jpg') return 'image/jpeg';
  return clean;
}

export function detectPixReceiptMimeFromBytes(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 3) return null;

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return 'image/gif';
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  return null;
}

async function readFileHeaderBytes(file, length = 16) {
  if (typeof file?.slice === 'function') {
    const chunk = file.slice(0, length);
    if (typeof chunk?.arrayBuffer === 'function') {
      return new Uint8Array(await chunk.arrayBuffer());
    }
  }
  if (typeof file?.arrayBuffer === 'function') {
    return new Uint8Array(await file.arrayBuffer()).slice(0, length);
  }
  return null;
}

export async function validatePixReceiptFile(file) {
  if (!file || typeof file.size !== 'number') {
    return { ok: false, error: 'Arquivo de comprovante inválido.' };
  }
  if (file.size <= 0) {
    return { ok: false, error: 'O arquivo selecionado está vazio.' };
  }
  if (file.size > PIX_RECEIPT_MAX_BYTES) {
    return { ok: false, error: 'Arquivo muito grande. Limite de 5 MB.' };
  }

  const fileName = String(file.name || '').trim();
  const lastDot = fileName.lastIndexOf('.');
  const ext = lastDot > 0 ? fileName.slice(lastDot + 1).toLowerCase() : '';
  const expectedMime = PIX_RECEIPT_EXT_MIME[ext];
  if (!expectedMime) {
    return {
      ok: false,
      error: 'Formato não permitido. Envie apenas PNG, JPG/JPEG, WebP, GIF ou PDF.'
    };
  }

  const declaredMime = normalizePixReceiptMime(file.type);
  if (declaredMime && declaredMime !== 'application/octet-stream') {
    if (!PIX_RECEIPT_ALLOWED_MIMES.has(declaredMime) || declaredMime !== expectedMime) {
      return {
        ok: false,
        error: 'Tipo de arquivo não permitido ou incompatível com a extensão.'
      };
    }
  }

  const headerBytes = await readFileHeaderBytes(file);
  if (headerBytes) {
    const detectedMime = detectPixReceiptMimeFromBytes(headerBytes);
    if (!detectedMime || detectedMime !== expectedMime) {
      return {
        ok: false,
        error: 'O conteúdo do arquivo não corresponde a uma imagem (PNG, JPG, WebP, GIF) ou PDF válido.'
      };
    }
  } else if (!declaredMime || declaredMime === 'application/octet-stream') {
    return {
      ok: false,
      error: 'Não foi possível validar o tipo real do arquivo selecionado.'
    };
  }

  return { ok: true, ext, mimeType: expectedMime };
}

function getTrustedSupabaseOrigin() {
  try {
    return SUPABASE_URL ? new URL(SUPABASE_URL).origin : '';
  } catch {
    return '';
  }
}

function isSafeStorageUrlForBucket(rawUrl, bucketName) {
  const trustedOrigin = getTrustedSupabaseOrigin();
  if (!trustedOrigin) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || parsed.origin !== trustedOrigin) {
      return false;
    }
    const decodedPath = decodeURIComponent(parsed.pathname);
    if (decodedPath.includes('..') || decodedPath.includes('\\')) {
      return false;
    }
    const escapedBucket = bucketName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const storagePathRe = new RegExp(
      `^/storage/v1/object/(?:sign|authenticated|public)/${escapedBucket}/[^/].+`
    );
    return storagePathRe.test(decodedPath);
  } catch {
    return false;
  }
}

function isSafeBucketRelativePath(rawPath) {
  if (!rawPath || rawPath.startsWith('/') || rawPath.startsWith('\\') || rawPath.startsWith('//')) {
    return false;
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawPath) || rawPath.includes(':') || rawPath.includes('\\')) {
    return false;
  }
  if (rawPath.includes('?') || rawPath.includes('#')) {
    return false;
  }
  const segments = rawPath.split('/');
  return !segments.some((seg) => !seg || seg === '.' || seg === '..');
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function isValidUuid(val) {
  return UUID_REGEX.test(String(val || '').trim());
}

function generateTempPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let pass = 'Tupta@';
  for (let i = 0; i < 6; i += 1) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pass;
}
import { cleanCalendarEventTitle, store } from '../store.js';

const PROFILE_PHOTOS_BUCKET = 'profile-photos';
const PROFILE_PHOTO_PATH = (userId) => `${userId}/profile-picture`;
const PROFILE_PHOTO_MAX_SIZE = 5 * 1024 * 1024;
const PROFILE_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const EVENT_IMAGES_BUCKET = 'public-assets';
const EVENT_IMAGE_MAX_SIZE = 5 * 1024 * 1024;
const EVENT_IMAGE_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};

function mapCalendarEvent(row, client) {
  const imagePath = row.imagem_path || '';
  const imageUrl = imagePath
    ? client.storage.from(EVENT_IMAGES_BUCKET).getPublicUrl(imagePath).data?.publicUrl || ''
    : '';
  return {
    id: row.id,
    data: row.data,
    titulo: cleanCalendarEventTitle(row.titulo),
    horario: row.horario || '',
    tipo: row.tipo || 'gira',
    visibilidade: row.visibilidade || 'publico',
    descricao: row.descricao || '',
    imagemPath: imagePath,
    imagemUrl: imageUrl,
    imagemProporcao: row.imagem_proporcao === '1:1' ? '1:1' : '16:9'
  };
}

function normalizeEventImageRatio(value) {
  return value === '1:1' ? '1:1' : '16:9';
}

function mapProfileToMedium(p) {
  return {
    id: p.id,
    nome: p.nome,
    email: p.email || '',
    telefone: p.telefone || '',
    data_nascimento: p.data_nascimento || '',
    sexo: p.sexo || '',
    role: p.role || 'medium',
    status: p.status || 'ativo',
    funcao: p.funcao_casa || 'Médium em Desenvolvimento',
    orixas_guias: p.orixas_guias || {},
    diario_espiritual: p.diario_espiritual || '',
    valorPadrao: Number(p.valor_mensalidade ?? 100),
    vencimentoDia: Number(p.vencimento_dia ?? 10)
  };
}

function mapQueueSession(row) {
  return {
    id: row.id,
    eventoId: row.evento_id || '',
    titulo: row.titulo_gira,
    data: row.data_gira,
    status: row.status,
    horaAbertura: row.hora_abertura ? String(row.hora_abertura).slice(0, 5) : '',
    horaFechamento: row.hora_fechamento ? String(row.hora_fechamento).slice(0, 5) : '',
    cambonoId: row.cambono_id || '',
    limiteOnline: row.limite_online_hora || '',
    limitePresencial: row.limite_presencial_hora || ''
  };
}

function mapQueueEntity(row) {
  return {
    id: row.id,
    sessaoId: row.sessao_id,
    nome: row.nome_entidade,
    linha: row.linha_trabalho || '',
    mediumResponsavel: row.medium_responsavel || '',
    ativa: Boolean(row.ativa)
  };
}

function mapQueueAttendance(row) {
  return {
    id: row.id,
    sessaoId: row.sessao_id,
    consulenteNome: row.consulente_nome,
    canal: row.canal_origem,
    entidadeId: row.entidade_id || null,
    status: row.status,
    observacao: row.observacao_cambono || '',
    ordem: Number(row.ordem || 0),
    criadoEm: row.created_at ? new Date(row.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '',
    chamadoEm: row.chamado_em || '',
    finalizadoEm: row.finalizado_em || ''
  };
}

async function syncFilaGiraData(client) {
  const [sessionsResult, entitiesResult, attendanceResult] = await Promise.all([
    client.from('fila_gira_sessoes').select('*').order('data_gira'),
    client.from('fila_gira_entidades').select('*').order('created_at'),
    client.from('fila_gira_atendimentos').select('*').order('ordem')
  ]);
  const error = sessionsResult.error || entitiesResult.error || attendanceResult.error;
  if (error) return { ok: false, error: error.message };

  const sessions = (sessionsResult.data || []).map(mapQueueSession);
  store.state.filaGira.sessoes = sessions;
  store.state.filaGira.sessaoAtiva =
    sessions.find((session) => session.status === 'aberta') || sessions[sessions.length - 1] || null;
  store.state.filaGira.entidades = (entitiesResult.data || []).map(mapQueueEntity);
  store.state.filaGira.atendimentos = (attendanceResult.data || []).map(mapQueueAttendance);
  return { ok: true };
}

export const supabaseService = {
  isConfigured() {
    return isSupabaseConfigured();
  },

  async initSession() {
    const res = await store.loadSessionFromSupabase();
    if (res.status === 'authenticated') {
      await this.syncAuthenticatedData();
      return res;
    }
    return res;
  },

  async signIn(email, password) {
    const client = getSupabaseClient();
    if (!client) {
      return { ok: false, error: 'Supabase não configurado.' };
    }

    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) {
      return { ok: false, error: error.message };
    }

    const { data: profile, error: profError } = await client
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .single();

    if (profError || !profile) {
      await client.auth.signOut().catch(() => null);
      store.logout();
      return { ok: false, error: 'Perfil do usuário não encontrado no banco.' };
    }

    // REGRA CRÍTICA (TUPTA-04): Bloquear acesso de usuário inativo sem excluir dados
    if (profile.status === 'inativo') {
      await client.auth.signOut().catch(() => null);
      store.logout();
      return {
        ok: false,
        inactive: true,
        error: 'Seu acesso está temporariamente inativo. Procure a direção do TUPTA.'
      };
    }

    store.setUserFromProfile(profile);
    await this.syncAuthenticatedData();
    return { ok: true, profile };
  },

  async resetPassword(email) {
    const client = getSupabaseClient();
    if (!client) return { ok: true, demo: true };
    const { error } = await client.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  },

  async signOut() {
    await store.signOutSupabase();
  },

  async updateOwnProfile({ nome, telefone, data_nascimento, endereco, cep }) {
    const user = store.state.user;
    if (!user?.uid || user.perfil !== 'medium') {
      return { ok: false, error: 'Não foi possível identificar seu perfil.' };
    }
    if (!String(nome || '').trim()) {
      return { ok: false, error: 'Informe seu nome completo.' };
    }
    const cepDigits = String(cep || '').replace(/\D/g, '');
    if (cepDigits && cepDigits.length !== 8) {
      return { ok: false, error: 'Informe um CEP válido com 8 números.' };
    }

    const client = getSupabaseClient();
    if (!client) {
      return { ok: false, error: 'Supabase não configurado. Seus dados não foram salvos.' };
    }

    const { data: profile, error } = await client
      .from('profiles')
      .update({
        nome: String(nome).trim(),
        telefone: String(telefone || '').trim() || null,
        data_nascimento: String(data_nascimento || '').trim() || null,
        endereco: String(endereco || '').trim() || null,
        cep: cepDigits ? `${cepDigits.slice(0, 5)}-${cepDigits.slice(5)}` : null
      })
      .eq('id', user.uid)
      .select('*')
      .maybeSingle();

    if (error) return { ok: false, error: error.message };
    if (!profile) return { ok: false, error: 'Seu perfil não foi atualizado. Verifique se o cadastro está ativo.' };

    store.setUserFromProfile(profile);
    return { ok: true, profile };
  },

  async getOwnProfilePhotoUrl() {
    const user = store.state.user;
    if (!user?.uid || user.perfil !== 'medium') {
      return { ok: false, error: 'Não foi possível identificar seu perfil.' };
    }

    const client = getSupabaseClient();
    if (!client) {
      return { ok: false, error: 'Supabase não configurado. A foto não pode ser carregada.' };
    }

    try {
      const { data, error } = await client.storage
        .from(PROFILE_PHOTOS_BUCKET)
        .createSignedUrl(PROFILE_PHOTO_PATH(user.uid), 3600);

      if (error) {
        if (String(error.statusCode) === '404' && /object not found/i.test(error.message || '')) {
          return { ok: true, url: null };
        }
        return { ok: false, error: error.message || 'Não foi possível carregar a foto.' };
      }

      return { ok: true, url: data?.signedUrl || null };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'Não foi possível carregar a foto.' };
    }
  },

  async uploadOwnProfilePhoto(file) {
    const user = store.state.user;
    if (!user?.uid || user.perfil !== 'medium' || !store.isActiveUser()) {
      return { ok: false, error: 'Somente médiuns ativos podem atualizar a foto do perfil.' };
    }
    if (!file || !PROFILE_PHOTO_TYPES.has(file.type)) {
      return { ok: false, error: 'Selecione uma imagem JPG, PNG ou WEBP.' };
    }
    if (file.size <= 0 || file.size > PROFILE_PHOTO_MAX_SIZE) {
      return { ok: false, error: 'A imagem deve ter até 5 MB.' };
    }

    const client = getSupabaseClient();
    if (!client) {
      return { ok: false, error: 'Supabase não configurado. A foto não foi enviada.' };
    }

    try {
      const { error } = await client.storage
        .from(PROFILE_PHOTOS_BUCKET)
        .upload(PROFILE_PHOTO_PATH(user.uid), file, {
          cacheControl: '3600',
          contentType: file.type,
          upsert: true
        });

      if (error) return { ok: false, error: error.message || 'Não foi possível enviar a foto.' };
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'Não foi possível enviar a foto.' };
    }
  },

  async syncPublicData() {
    const client = getSupabaseClient() || (await initializeSupabase());
    if (!client) return;

    const [{ data: eventos }, { data: comunicados }] = await Promise.all([
      client.from('eventos_calendario').select('*').eq('visibilidade', 'publico').order('data'),
      client.from('comunicados').select('*').eq('visibilidade', 'publico').order('data_publicacao', { ascending: false })
    ]);

    if (Array.isArray(eventos) && eventos.length > 0) {
      store.state.eventos = eventos.map((event) => mapCalendarEvent(event, client));
    }

    if (Array.isArray(comunicados) && comunicados.length > 0) {
      store.state.comunicados = comunicados.map((c) => ({
        id: c.id,
        titulo: c.titulo,
        resumo: c.resumo,
        data: c.data_publicacao,
        imagem: c.imagem_url || './assets/gira-cafe.svg',
        visibilidade: c.visibilidade || 'publico'
      }));
    }
    const filaResult = await syncFilaGiraData(client);
    if (!filaResult.ok) console.warn(`Não foi possível sincronizar a fila: ${filaResult.error}`);
    store.save();
  },

  async syncAuthenticatedData() {
    const client = getSupabaseClient();
    const user = store.state.user;
    if (!client || !user) return;

    const isAdmin = user.perfil === 'admin';

    const queries = [
      client.from('eventos_calendario').select('*').order('data'),
      client.from('comunicados').select('*').order('data_publicacao', { ascending: false }),
      client.from('obrigacoes').select('*').order('data_realizacao', { ascending: false }),
      client.from('termos_assinados').select('*').order('assinado_em', { ascending: false }),
      client.from('apostila_conteudos').select('*').order('ordem'),
      client.from('mensagens_direcao').select('*').order('created_at', { ascending: false }),
      isAdmin
        ? client
            .from('mensalidades')
            .select('*, pagamentos_mensalidade(*), profiles(id, nome, email, role, status)')
            .order('competencia', { ascending: false })
        : client
            .from('mensalidades')
            .select('*, pagamentos_mensalidade(*)')
            .eq('medium_id', user.uid),
      client.from('apostilas_pdf').select('*').order('ordem'),
      client.from('apostilas_liberacoes').select('*').order('liberado_em', { ascending: false })
    ];

    if (isAdmin) {
      queries.push(client.from('profiles').select('*').order('nome'));
      queries.push(client.from('pre_cadastros_consulentes').select('*').order('created_at', { ascending: false }));
      queries.push(client.from('barcos_buzios').select('*, barco_participantes(*)').order('created_at', { ascending: false }));
    }

    const results = await Promise.all(
      queries.map((q) =>
        Promise.resolve(q).catch((err) => ({ data: null, error: err }))
      )
    );
    const [evRes, comRes, obrRes, termRes, apRes, msgRes, mensRes, apPdfRes, apLibRes, profRes, preRes, barcRes] = results;

    if (Array.isArray(evRes?.data)) {
      store.state.eventos = evRes.data.map((event) => mapCalendarEvent(event, client));
    }

    if (Array.isArray(comRes?.data)) {
      store.state.comunicados = comRes.data.map((c) => ({
        id: c.id,
        titulo: c.titulo,
        resumo: c.resumo,
        data: c.data_publicacao,
        imagem: c.imagem_url || './assets/gira-cafe.svg',
        visibilidade: c.visibilidade || 'mediuns'
      }));
    }

    if (Array.isArray(obrRes?.data)) {
      store.state.obrigacoes = obrRes.data;
    }

    if (Array.isArray(termRes?.data)) {
      store.state.termosAssinados = termRes.data;
    }

    if (Array.isArray(apRes?.data)) {
      store.state.apostilaConteudos = apRes.data;
    } else if (apRes?.error) {
      // RLS bloqueia inativos/consulentes
      store.state.apostilaConteudos = [];
    }

    if (Array.isArray(apPdfRes?.data) && apPdfRes.data.length > 0) {
      store.state.apostilasPdf = apPdfRes.data;
    }

    if (Array.isArray(apLibRes?.data)) {
      store.state.apostilasLiberacoes = apLibRes.data;
    }

    const [logsRes, diarioRes, caixaRes, escalaRes] = await Promise.all([
      isAdmin
        ? client.from('apostilas_logs_acesso').select('*').order('created_at', { ascending: false }).limit(80)
        : Promise.resolve({ data: null }),
      client.from('diario_espiritual_entries').select('*').eq('medium_id', user.uid).order('data_gira', { ascending: false }),
      isAdmin
        ? client.from('fluxo_caixa').select('*').order('data', { ascending: false })
        : Promise.resolve({ data: null }),
      client.from('escalas_limpeza').select('*').order('data', { ascending: true })
    ]);

    if (Array.isArray(logsRes?.data)) store.state.apostilasLogs = logsRes.data;
    if (Array.isArray(diarioRes?.data)) store.state.diarioEntries = diarioRes.data;
    if (Array.isArray(caixaRes?.data)) store.state.fluxoCaixa = caixaRes.data;
    if (Array.isArray(escalaRes?.data)) store.state.escalasLimpeza = escalaRes.data;

    if (Array.isArray(msgRes?.data)) {
      store.state.mensagensDirecao = msgRes.data;
    }

    if (!isAdmin && Array.isArray(mensRes?.data) && mensRes.data.length === 0) {
      store.state.mensalidades = {};
    }

    if (Array.isArray(mensRes?.data) && mensRes.data.length > 0) {
      if (!isAdmin) {
        const mapped = {};
        mensRes.data.forEach((m) => {
          mapped[m.competencia] = {
            id: m.id,
            competencia: m.competencia,
            vencimentoDia: m.vencimento_dia,
            valorTotal: Number(m.valor_total),
            valorPago: Number(m.valor_pago),
            status: m.status,
            observacoes: m.observacoes || '',
            pagamentos: (m.pagamentos_mensalidade || []).map((p) => ({
              id: p.id,
              data: p.data_pagamento,
              valor: Number(p.valor),
              descricao:
                p.observacoes ||
                (p.status_validacao === 'pendente' ? 'Aguardando validação' : 'Pagamento'),
              forma: p.forma_pagamento,
              comprovante_url: p.comprovante_url || '',
              status_validacao: p.status_validacao
            }))
          };
        });
        store.state.mensalidades = mapped;
      } else {
        store.state.adminMensalidadesList = mensRes.data;
        const byComp = {};
        mensRes.data.forEach((m) => {
          const c = m.competencia;
          if (!byComp[c]) {
            byComp[c] = {
              competencia: c,
              vencimentoDia: 10,
              valorTotal: 0,
              valorPago: 0,
              status: 'pendente',
              observacoes: '',
              pagamentos: [],
              count: 0
            };
          }
          byComp[c].count += 1;
          byComp[c].valorTotal += Number(m.valor_total || 0);
          byComp[c].valorPago += Number(m.valor_pago || 0);
          (m.pagamentos_mensalidade || []).forEach((p) => {
            byComp[c].pagamentos.push({
              id: p.id,
              data: p.data_pagamento,
              valor: Number(p.valor),
              descricao: `${m.profiles?.nome ? `${m.profiles.nome} — ` : ''}${
                p.observacoes ||
                (p.status_validacao === 'pendente' ? 'Aguardando validação' : 'Pagamento')
              }`,
              forma: p.forma_pagamento,
              comprovante_url: p.comprovante_url || '',
              status_validacao: p.status_validacao,
              mensalidade_id: m.id
            });
          });
        });
        Object.values(byComp).forEach((agg) => {
          agg.status = agg.valorPago >= agg.valorTotal && agg.valorTotal > 0 ? 'pago' : 'pendente';
          agg.observacoes = `Consolidado da competência ${agg.competencia} (${agg.count} registro(s)).`;
          delete agg.count;
        });
        store.state.mensalidades = { ...store.state.mensalidades, ...byComp };
      }
    }
    store.recomputeAdminStats();

    if (isAdmin) {
      if (Array.isArray(profRes?.data)) {
        store.state.mediums = profRes.data.map(mapProfileToMedium);
        store.recomputeAdminStats();
      }
      if (Array.isArray(preRes?.data)) {
        store.state.preCadastros = preRes.data;
      }
      if (Array.isArray(barcRes?.data)) {
        store.state.barcos = barcRes.data.map((b) => ({
          ...b,
          participantes: b.barco_participantes || []
        }));
      }
    }

    const filaResult = await syncFilaGiraData(client);
    if (!filaResult.ok) console.warn(`Não foi possível sincronizar a fila: ${filaResult.error}`);
    store.save();
  },

  async submitPreCadastro({ nome, telefone, email, mensagem }) {
    let client = getSupabaseClient();
    if (!client && isSupabaseConfigured()) {
      try {
        client = await initializeSupabase();
      } catch (error) {
        return { ok: false, error: `Não foi possível conectar ao Supabase: ${error.message}` };
      }
    }
    const record = {
      id: `pre-${Date.now()}`,
      nome: nome.trim(),
      telefone: telefone.trim(),
      email: (email || '').trim(),
      mensagem: (mensagem || '').trim(),
      status: 'pendente',
      created_at: new Date().toISOString()
    };

    if (client) {
      const { error } = await client.from('pre_cadastros_consulentes').insert({
        nome: record.nome,
        telefone: record.telefone,
        email: record.email || null,
        mensagem: record.mensagem || null
      });
      if (error) return { ok: false, error: error.message };
    }

    store.state.preCadastros.unshift(record);
    store.save();
    return { ok: true, record };
  },

  async sendPasswordResetForMedium(email) {
    const client = getSupabaseClient();
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!client || !cleanEmail) return { ok: false };
    try {
      const redirectTo = typeof window !== 'undefined' ? window.location.href.split('#')[0].split('?')[0] : undefined;
      const { error } = await client.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    } catch {
      return { ok: false };
    }
  },

  async toggleMediumStatus(mediumId) {
    const target = store.state.mediums.find((m) => m.id === mediumId);
    if (!target) return { ok: false, error: 'Médium não encontrado.' };

    const nextStatus = target.status === 'ativo' ? 'inativo' : 'ativo';
    const client = getSupabaseClient();
    if (client && isValidUuid(mediumId)) {
      const { error } = await client
        .from('profiles')
        .update({ status: nextStatus })
        .eq('id', mediumId);
      if (error) return { ok: false, error: error.message };
    }

    target.status = nextStatus;
    if (store.state.user?.uid === mediumId) {
      store.state.user.status = nextStatus;
    }
    store.recomputeAdminStats();
    store.save();
    return { ok: true, status: nextStatus };
  },

  async provisionMediumAuthAccess(mediumId, { email, password }) {
    const target = store.state.mediums.find((m) => m.id === mediumId);
    if (!target) return { ok: false, error: 'Médium não encontrado.' };

    const cleanEmail = (email || target.email || '').trim().toLowerCase();
    const cleanPass = (password || '').trim() || generateTempPassword();
    if (!cleanEmail) {
      return { ok: false, error: 'Informe um e-mail válido para gerar o acesso.' };
    }
    if (cleanPass.length < 6) {
      return { ok: false, error: 'A senha deve ter no mínimo 6 caracteres.' };
    }

    const client = getSupabaseClient();
    if (!client) {
      target.email = cleanEmail;
      target.pendingAuthInvite = false;
      store.save();
      return { ok: true, email: cleanEmail, password: cleanPass, id: target.id, localOnly: true };
    }

    const isoClient = await createIsolatedAuthClient();
    const redirectTo = typeof window !== 'undefined' ? window.location.href.split('#')[0].split('?')[0] : undefined;
    const targetRole = target.role || 'medium';
    const targetFuncao = target.funcao || (targetRole === 'pre_medium' ? 'Pré-Médium' : 'Médium de Corrente');
    const { data: signUpData, error: signUpErr } = await isoClient.auth.signUp({
      email: cleanEmail,
      password: cleanPass,
      options: {
        emailRedirectTo: redirectTo,
        data: {
          nome: target.nome,
          telefone: target.telefone || '',
          role: targetRole,
          funcao_casa: targetFuncao
        }
      }
    });

    if (signUpErr) {
      if (String(signUpErr.message || '').toLowerCase().includes('rate limit')) {
        return {
          ok: false,
          error:
            'Limite de envio de e-mails do Supabase Auth atingido temporariamente (email rate limit exceeded). Aguarde alguns minutos ou desative "Confirm email" / configure SMTP no Supabase.'
        };
      }
      return { ok: false, error: `Falha ao criar login no Supabase Auth: ${signUpErr.message}` };
    }

    const newUid = signUpData?.user?.id;
    if (!newUid || !isValidUuid(newUid)) {
      return {
        ok: false,
        error: 'E-mail já cadastrado ou aguardando confirmação no Supabase Auth.'
      };
    }

    const { error: profErr } = await client.from('profiles').upsert({
      id: newUid,
      nome: target.nome,
      email: cleanEmail,
      telefone: target.telefone || '',
      role: target.role || 'pre_medium',
      status: target.status || 'ativo',
      funcao_casa: target.funcao || 'Médium em Desenvolvimento',
      valor_mensalidade: Number(target.valorPadrao || 100),
      vencimento_dia: Number(target.vencimentoDia || 10),
      orixas_guias: target.orixas_guias || {}
    });

    if (profErr) {
      return { ok: false, error: `Usuário criado, mas falhou ao gravar perfil: ${profErr.message}` };
    }

    const oldId = target.id;
    target.id = newUid;
    target.email = cleanEmail;
    target.pendingAuthInvite = false;

    (store.state.barcos || []).forEach((b) => {
      (b.participantes || []).forEach((p) => {
        if (p.profile_id === oldId) p.profile_id = newUid;
      });
    });
    (store.state.obrigacoes || []).forEach((o) => {
      if (o.medium_id === oldId) o.medium_id = newUid;
    });

    store.recomputeAdminStats();
    store.save();
    return {
      ok: true,
      id: newUid,
      email: cleanEmail,
      password: cleanPass,
      needsEmailConfirm: !signUpData?.session
    };
  },

  async saveMediumBandSheet(mediumId, sheet) {
    const user = store.state.user;
    if (!user || user.perfil !== 'admin') {
      return { ok: false, error: 'Somente usuários com perfil Administrador podem preencher esta ficha.' };
    }
    if (!sheet || !Array.isArray(sheet.linhas)) {
      return { ok: false, error: 'Os dados da ficha estão incompletos.' };
    }

    const targetMedium = store.state.mediums.find(
      (medium) => medium.id === mediumId && medium.role === 'medium'
    );
    if (!targetMedium) return { ok: false, error: 'Médium não encontrado.' };

    const currentOrixas =
      targetMedium.orixas_guias &&
      typeof targetMedium.orixas_guias === 'object' &&
      !Array.isArray(targetMedium.orixas_guias)
        ? targetMedium.orixas_guias
        : {};
    const updatedOrixas = { ...currentOrixas, banda_mediunica: sheet };
    const client = getSupabaseClient();

    if (client) {
      if (!isValidUuid(targetMedium.id)) {
        return { ok: false, error: 'Não foi possível identificar o perfil do médium no Supabase.' };
      }

      const { data, error } = await client
        .from('profiles')
        .update({ orixas_guias: updatedOrixas })
        .eq('id', targetMedium.id)
        .select('id')
        .maybeSingle();
      if (error) return { ok: false, error: error.message };
      if (!data) return { ok: false, error: 'A ficha não foi atualizada. Confirme as permissões e o perfil selecionado.' };
    }

    targetMedium.orixas_guias = updatedOrixas;
    store.save();
    return { ok: true, localOnlyWarning: !client };
  },

  async saveMediumDetails(mediumId, updates) {
    const target = store.state.mediums.find((m) => m.id === mediumId);
    if (!target) return { ok: false, error: 'Médium não encontrado.' };

    const client = getSupabaseClient();
    const cleanEmail = (updates.email ?? target.email ?? '').trim().toLowerCase();

    if (client) {
      if (isValidUuid(mediumId)) {
        const { error } = await client
          .from('profiles')
          .update({
            nome: updates.nome,
            email: cleanEmail || null,
            telefone: updates.telefone,
            funcao_casa: updates.funcao,
            valor_mensalidade: Number(updates.valorPadrao || 100),
            vencimento_dia: Number(updates.vencimentoDia || 10),
            orixas_guias: updates.orixas_guias || target.orixas_guias || {}
          })
          .eq('id', mediumId);
        if (error) return { ok: false, error: error.message };
      } else {
        Object.assign(target, { ...updates, email: cleanEmail });
        if (cleanEmail && updates.senhaInicial) {
          const prov = await this.provisionMediumAuthAccess(mediumId, {
            email: cleanEmail,
            password: updates.senhaInicial
          });
          if (!prov.ok) return prov;
          return { ok: true, credentials: prov };
        }
        store.save();
        return { ok: true, localOnlyWarning: true };
      }
    }

    Object.assign(target, { ...updates, email: cleanEmail });
    store.save();
    return { ok: true };
  },

  async addMediumLocalOrPre({
    nome,
    email,
    senha,
    telefone,
    funcao,
    role = 'pre_medium',
    valorPadrao = 100,
    vencimentoDia = 10
  }) {
    const cleanNome = (nome || '').trim();
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanTel = (telefone || '').trim();
    const cleanFuncao =
      (funcao || '').trim() || (role === 'pre_medium' ? 'Pré-Médium' : 'Médium de Corrente');
    const client = getSupabaseClient();

    if (client && cleanEmail) {
      const passwordToUse = (senha || '').trim() || generateTempPassword();
      if (passwordToUse.length < 6) {
        return { ok: false, error: 'A senha de acesso deve ter pelo menos 6 caracteres.' };
      }

      const isoClient = await createIsolatedAuthClient();
      const redirectTo = typeof window !== 'undefined' ? window.location.href.split('#')[0].split('?')[0] : undefined;
      const { data: signUpData, error: signUpErr } = await isoClient.auth.signUp({
        email: cleanEmail,
        password: passwordToUse,
        options: {
          emailRedirectTo: redirectTo,
          data: {
            nome: cleanNome,
            telefone: cleanTel,
            role,
            funcao_casa: cleanFuncao
          }
        }
      });

      if (signUpErr) {
        if (String(signUpErr.message || '').toLowerCase().includes('rate limit')) {
        return {
          ok: false,
          error:
            'Limite de envio de e-mails do Supabase Auth atingido temporariamente (email rate limit exceeded). Aguarde alguns minutos, desative "Confirm email" em Authentication > Providers > Email no Supabase ou configure um SMTP próprio.'
        };
      }
      return { ok: false, error: `Erro ao criar usuário de acesso: ${signUpErr.message}` };
      }

      const newUid = signUpData?.user?.id;
      if (!newUid || !isValidUuid(newUid)) {
        return {
          ok: false,
          error: 'Não foi possível obter o UUID do usuário no Supabase Auth (verifique se o e-mail já existe).'
        };
      }

      const { error: profErr } = await client.from('profiles').upsert({
        id: newUid,
        nome: cleanNome,
        email: cleanEmail,
        telefone: cleanTel,
        role,
        status: 'ativo',
        funcao_casa: cleanFuncao,
        orixas_guias: {},
        diario_espiritual: '',
        valor_mensalidade: Number(valorPadrao || 100),
        vencimento_dia: Number(vencimentoDia || 10)
      });

      if (profErr) {
        return { ok: false, error: `Erro ao gravar perfil no banco: ${profErr.message}` };
      }

      const item = {
        id: newUid,
        nome: cleanNome,
        email: cleanEmail,
        telefone: cleanTel,
        data_nascimento: '',
        sexo: '',
        role,
        status: 'ativo',
        funcao: cleanFuncao,
        orixas_guias: {},
        diario_espiritual: '',
        valorPadrao: Number(valorPadrao || 100),
        vencimentoDia: Number(vencimentoDia || 10)
      };
      store.state.mediums.unshift(item);
      store.recomputeAdminStats();
      store.save();
      return {
        ok: true,
        item,
        credentials: {
          email: cleanEmail,
          password: passwordToUse,
          needsEmailConfirm: !signUpData?.session
        }
      };
    }

    const item = {
      id: `med-${Date.now()}`,
      nome: cleanNome,
      email: cleanEmail,
      telefone: cleanTel,
      data_nascimento: '',
      sexo: '',
      role,
      status: 'ativo',
      funcao: cleanFuncao,
      orixas_guias: {},
      diario_espiritual: '',
      valorPadrao: Number(valorPadrao || 100),
      vencimentoDia: Number(vencimentoDia || 10),
      pendingAuthInvite: Boolean(client)
    };
    store.state.mediums.unshift(item);
    store.recomputeAdminStats();
    store.save();
    return {
      ok: true,
      item,
      localOnly: Boolean(client)
    };
  },

  async createObrigacao({ medium_id, tipo, data_realizacao, observacoes }) {
    const client = getSupabaseClient();
    const record = {
      id: `obr-${Date.now()}`,
      medium_id,
      tipo,
      data_realizacao,
      observacoes: (observacoes || '').trim(),
      registrado_por: store.state.user?.uid || null,
      created_at: new Date().toISOString()
    };

    if (client && isValidUuid(medium_id)) {
      const { data, error } = await client
        .from('obrigacoes')
        .insert({
          medium_id,
          tipo,
          data_realizacao,
          observacoes: record.observacoes,
          registrado_por: store.state.user?.uid || null
        })
        .select()
        .single();
      if (error) return { ok: false, error: error.message };
      if (data) record.id = data.id;
    }

    store.state.obrigacoes.unshift(record);
    store.save();
    return { ok: true, record };
  },

  async createBarco({ nome_barco, data_jogo, valor, lista_materiais }) {
    const client = getSupabaseClient();
    const record = {
      id: `barco-${Date.now()}`,
      nome_barco: nome_barco.trim(),
      data_jogo,
      valor: Number(valor || 0),
      lista_materiais: (lista_materiais || '').trim(),
      status: 'aberto',
      participantes: []
    };

    if (client) {
      const { data, error } = await client
        .from('barcos_buzios')
        .insert({
          nome_barco: record.nome_barco,
          data_jogo: record.data_jogo || null,
          valor: record.valor,
          lista_materiais: record.lista_materiais,
          status: 'aberto'
        })
        .select()
        .single();
      if (error) return { ok: false, error: error.message };
      if (data) record.id = data.id;
    }

    store.state.barcos.unshift(record);
    store.save();
    return { ok: true, record };
  },

  async addBarcoParticipante({ barco_id, profile_id = null, pre_cadastro_id = null, nome, valor_pago = 0, confirmado = false }) {
    const barco = store.state.barcos.find((b) => b.id === barco_id);
    if (!barco) return { ok: false, error: 'Barco não encontrado.' };

    const client = getSupabaseClient();
    const part = {
      id: `bp-${Date.now()}`,
      barco_id,
      profile_id,
      pre_cadastro_id,
      nome: nome.trim(),
      valor_pago: Number(valor_pago || 0),
      confirmado: Boolean(confirmado)
    };

    if (client) {
      const { data, error } = await client
        .from('barco_participantes')
        .insert({
          barco_id,
          profile_id,
          pre_cadastro_id,
          nome: part.nome,
          valor_pago: part.valor_pago,
          confirmado: part.confirmado
        })
        .select()
        .single();
      if (error) return { ok: false, error: error.message };
      if (data) part.id = data.id;
    }

    if (pre_cadastro_id) {
      const pre = store.state.preCadastros.find((p) => p.id === pre_cadastro_id);
      if (pre) pre.status = 'em_barco';
      if (client) {
        await client.from('pre_cadastros_consulentes').update({ status: 'em_barco' }).eq('id', pre_cadastro_id);
      }
    }

    barco.participantes.push(part);
    store.save();
    return { ok: true, part };
  },

  async convertParticipanteToMedium(barcoId, participanteId) {
    const barco = store.state.barcos.find((b) => b.id === barcoId);
    const part = barco?.participantes.find((p) => p.id === participanteId);
    if (!part) return { ok: false, error: 'Participante não encontrado.' };

    const client = getSupabaseClient();

    if (part.profile_id) {
      const med = store.state.mediums.find((m) => m.id === part.profile_id);
      if (med) {
        med.role = 'medium';
        med.status = 'ativo';
        if (med.funcao.toLowerCase().includes('pré')) {
          med.funcao = 'Médium em Desenvolvimento';
        }
      }
      if (client) {
        const { error } = await client
          .from('profiles')
          .update({ role: 'medium', status: 'ativo', funcao_casa: 'Médium em Desenvolvimento' })
          .eq('id', part.profile_id);
        if (error) return { ok: false, error: error.message };

        await client
          .from('barco_participantes')
          .update({ confirmado: true })
          .eq('id', participanteId);
      }
    } else {
      const pre = part.pre_cadastro_id
        ? store.state.preCadastros.find((p) => p.id === part.pre_cadastro_id)
        : null;
      if (client) {
        await client
          .from('barco_participantes')
          .update({ confirmado: true })
          .eq('id', participanteId);
        if (part.pre_cadastro_id) {
          await client
            .from('pre_cadastros_consulentes')
            .update({ status: 'em_barco' })
            .eq('id', part.pre_cadastro_id);
        }
      }
      const newMed = {
        id: `med-${Date.now()}`,
        nome: part.nome,
        email: pre?.email || '',
        telefone: pre?.telefone || '',
        data_nascimento: '',
        sexo: '',
        role: 'medium',
        status: 'ativo',
        funcao: 'Médium em Desenvolvimento',
        orixas_guias: {},
        diario_espiritual: '',
        valorPadrao: 100,
        vencimentoDia: 10,
        pendingAuthInvite: Boolean(client)
      };
      store.state.mediums.unshift(newMed);
      part.profile_id = newMed.id;
    }

    part.confirmado = true;
    store.recomputeAdminStats();
    store.save();
    return { ok: true, pendingAuthInvite: Boolean(client && String(part.profile_id).startsWith('med-')) };
  },

  async toggleApostilaLiberacao(mediumId, apostilaId, liberar) {
    const user = store.state.user;
    if (!user || user.perfil !== 'admin') {
      return { ok: false, error: 'Apenas a Direção pode alterar liberações de apostilas.' };
    }

    const client = getSupabaseClient();
    if (client && isValidUuid(mediumId)) {
      if (liberar) {
        const { data, error } = await client
          .from('apostilas_liberacoes')
          .upsert(
            {
              apostila_id: apostilaId,
              medium_id: mediumId,
              liberado_por: user.uid
            },
            { onConflict: 'apostila_id,medium_id' }
          )
          .select()
          .single();
        if (error) return { ok: false, error: error.message };
        if (data) {
          store.state.apostilasLiberacoes = [
            data,
            ...(store.state.apostilasLiberacoes || []).filter(
              (l) => !(l.apostila_id === apostilaId && l.medium_id === mediumId)
            )
          ];
          store.save();
          return { ok: true };
        }
      } else {
        const { error } = await client
          .from('apostilas_liberacoes')
          .delete()
          .eq('apostila_id', apostilaId)
          .eq('medium_id', mediumId);
        if (error) return { ok: false, error: error.message };
      }
    }

    if (liberar) {
      const exists = (store.state.apostilasLiberacoes || []).some(
        (l) => l.apostila_id === apostilaId && l.medium_id === mediumId
      );
      if (!exists) {
        store.state.apostilasLiberacoes.unshift({
          id: `lib-${Date.now()}`,
          apostila_id: apostilaId,
          medium_id: mediumId,
          liberado_por: user.uid,
          liberado_em: new Date().toISOString()
        });
      }
    } else {
      store.state.apostilasLiberacoes = (store.state.apostilasLiberacoes || []).filter(
        (l) => !(l.apostila_id === apostilaId && l.medium_id === mediumId)
      );
    }

    store.save();
    return { ok: true };
  },

  async getApostilaSignedUrl(apostila, { download = false } = {}) {
    const user = store.state.user;
    if (!user || user.status !== 'ativo') {
      return { ok: false, error: 'Acesso restrito a integrantes ativos.' };
    }

    if (!store.hasApostilaAccess(apostila.id, user.uid)) {
      return { ok: false, error: 'Esta apostila ainda não foi liberada para o seu cadastro pela Direção.' };
    }

    const client = getSupabaseClient();
    if (!client) {
      return { ok: false, demo: true, error: 'Modo Demonstração ativo: conecte o Supabase para carregar o PDF real do bucket.' };
    }

    const options = download ? { download: `${apostila.arquivo_path || apostila.slug + '.pdf'}` } : {};
    const { data, error } = await client.storage
      .from('apostilas-pdf')
      .createSignedUrl(apostila.arquivo_path, 300, options);

    if (error || !data?.signedUrl) {
      return {
        ok: false,
        error: error?.message || `Arquivo "${apostila.arquivo_path}" não encontrado no bucket apostilas-pdf.`
      };
    }

    return { ok: true, url: data.signedUrl };
  },

  async getTermSignaturePreviewUrl(assinaturaUrl) {
    if (!assinaturaUrl) return '';
    if (assinaturaUrl.startsWith('data:') || assinaturaUrl.startsWith('http')) return assinaturaUrl;
    const client = getSupabaseClient();
    if (!client) return '';
    const { data } = await client.storage
      .from('assinaturas-digitais')
      .createSignedUrl(assinaturaUrl, 300);
    return data?.signedUrl || '';
  },

  async saveTermSignature({ tipo_termo, blob, dataUrl }) {
    const user = store.state.user;
    if (!user) return { ok: false, error: 'Usuário não autenticado.' };

    let assinaturaUrl = dataUrl || '';
    const client = getSupabaseClient();

    if (client && blob) {
      const filePath = `${user.uid}/${tipo_termo}-${Date.now()}.png`;
      const { error: uploadError } = await client.storage
        .from('assinaturas-digitais')
        .upload(filePath, blob, { contentType: 'image/png', upsert: false });
      if (uploadError) return { ok: false, error: uploadError.message };
      assinaturaUrl = filePath;

      const { error: insertError } = await client.from('termos_assinados').insert({
        profile_id: user.uid,
        tipo_termo,
        aceito: true,
        assinatura_url: assinaturaUrl,
        user_agent: navigator.userAgent
      });
      if (insertError) return { ok: false, error: insertError.message };
    }

    const record = {
      id: `termo-${Date.now()}`,
      profile_id: user.uid,
      tipo_termo,
      aceito: true,
      assinatura_url: assinaturaUrl,
      user_agent: navigator.userAgent,
      assinado_em: new Date().toISOString()
    };

    store.state.termosAssinados.unshift(record);
    store.save();
    return { ok: true, record };
  },

  async getPixReceiptPreviewUrl(comprovanteUrl) {
    const raw = String(comprovanteUrl || '').trim();
    if (!raw) return '';

    const lower = raw.toLowerCase();
    const client = getSupabaseClient();

    if (lower.startsWith('blob:')) {
      if (client) return '';
      try {
        const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
        if (currentOrigin && currentOrigin !== 'null' && !raw.startsWith(`blob:${currentOrigin}/`)) {
          return '';
        }
      } catch {
        // segue apenas com prefixo blob: em ambiente sem window
      }
      return raw;
    }

    if (lower.startsWith('data:') || lower.startsWith('javascript:') || lower.startsWith('http://')) {
      return '';
    }

    if (!client) return '';

    if (lower.startsWith('https://')) {
      return isSafeStorageUrlForBucket(raw, 'comprovantes-pix') ? raw : '';
    }

    if (!isSafeBucketRelativePath(raw)) {
      return '';
    }

    const { data } = await client.storage
      .from('comprovantes-pix')
      .createSignedUrl(raw, 300);
    const signedUrl = data?.signedUrl || '';
    return signedUrl && isSafeStorageUrlForBucket(signedUrl, 'comprovantes-pix') ? signedUrl : '';
  },

  async validatePixReceiptFile(file) {
    return validatePixReceiptFile(file);
  },

  async registerPaymentWithReceipt({
    competencia,
    valor,
    forma,
    observacao,
    file,
    targetMediumId = '',
    dataPagamento = ''
  }) {
    const user = store.state.user;
    if (!user) return { ok: false, error: 'Usuário não autenticado.' };

    const isAdmin = user.perfil === 'admin';
    const amount = Number(valor);
    if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: 'Informe um valor válido.' };
    if (isAdmin && !targetMediumId) return { ok: false, error: 'Selecione o médium pagador.' };
    if (isAdmin && !file) return { ok: false, error: 'Anexe o comprovante do Pix para registrar o pagamento.' };
    const paymentDate = dataPagamento || new Date().toISOString().slice(0, 10);
    const parsedPaymentDate = new Date(`${paymentDate}T00:00:00Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate) ||
      Number.isNaN(parsedPaymentDate.getTime()) ||
      parsedPaymentDate.toISOString().slice(0, 10) !== paymentDate
    ) {
      return { ok: false, error: 'Informe uma data de recebimento válida.' };
    }

    const effectiveMediumId = isAdmin && targetMediumId ? targetMediumId : user.uid;
    const targetMed = store.state.mediums.find((m) => m.id === effectiveMediumId);
    if (isAdmin && !targetMed) return { ok: false, error: 'Médium selecionado não encontrado.' };

    const adminFee = isAdmin
      ? (store.state.adminMensalidadesList || []).find(
          (row) => row.medium_id === effectiveMediumId && row.competencia === competencia
        )
      : null;
    if (isAdmin) {
      const total = Number(adminFee?.valor_total ?? targetMed?.valorPadrao ?? 100);
      const validatedAmount = (adminFee?.pagamentos_mensalidade || [])
        .filter((payment) => (payment.status_validacao || 'validado') === 'validado')
        .reduce((sum, payment) => sum + Number(payment.valor || 0), 0);
      const alreadyPaid = Math.min(total, Math.max(Number(adminFee?.valor_pago || 0), validatedAmount));
      if (amount > Math.max(0, total - alreadyPaid)) {
        return { ok: false, error: 'O valor informado excede o saldo restante da mensalidade.' };
      }
    }

    let validatedReceipt = null;
    if (file) {
      validatedReceipt = await validatePixReceiptFile(file);
      if (!validatedReceipt.ok) {
        return { ok: false, error: validatedReceipt.error };
      }
    }

    let comprovanteUrl = '';
    let comprovanteNome = file?.name || '';
    const client = getSupabaseClient();

    if (client && file) {
      const ext = validatedReceipt.ext;
      const filePath = `${effectiveMediumId}/${competencia}-${Date.now()}.${ext}`;
      const { error: upError } = await client.storage
        .from('comprovantes-pix')
        .upload(filePath, file, { contentType: validatedReceipt.mimeType, upsert: false });
      if (upError) return { ok: false, error: upError.message };
      comprovanteUrl = filePath;
    } else if (file) {
      comprovanteUrl = URL.createObjectURL(file);
    }

    if (client) {
      let mensalidadeId = null;
      if (!isAdmin) {
        mensalidadeId = store.state.mensalidades[competencia]?.id || null;
      } else if (Array.isArray(store.state.adminMensalidadesList)) {
        const existingRow = store.state.adminMensalidadesList.find(
          (r) => r.medium_id === effectiveMediumId && r.competencia === competencia
        );
        mensalidadeId = existingRow?.id || null;
      }

      if (!mensalidadeId) {
        const { data: createdMens, error: mensErr } = await client
          .from('mensalidades')
          .upsert(
            {
              medium_id: effectiveMediumId,
              competencia,
              vencimento_dia: targetMed?.vencimentoDia || user.vencimento_dia || 10,
              valor_total: targetMed?.valorPadrao || user.valor_mensalidade || 100
            },
            { onConflict: 'medium_id,competencia' }
          )
          .select()
          .single();
        if (mensErr) return { ok: false, error: mensErr.message };
        mensalidadeId = createdMens.id;
      }

      const { error: payErr } = await client.from('pagamentos_mensalidade').insert({
        mensalidade_id: mensalidadeId,
        medium_id: effectiveMediumId,
        valor: amount,
        forma_pagamento: forma,
        data_pagamento: paymentDate,
        observacoes: observacao || '',
        comprovante_url: comprovanteUrl || null,
        status_validacao: isAdmin ? 'validado' : 'pendente',
        validado_por: isAdmin ? user.uid : null,
        validado_em: isAdmin ? new Date().toISOString() : null
      });
      if (payErr) return { ok: false, error: payErr.message };

      if (isAdmin) {
        await this.syncAuthenticatedData();
        return { ok: true };
      }
    }

    if (isAdmin) {
      const records = Array.isArray(store.state.adminMensalidadesList) ? store.state.adminMensalidadesList : [];
      store.state.adminMensalidadesList = records;
      let monthly = records.find(
        (row) => row.medium_id === effectiveMediumId && row.competencia === competencia
      );
      if (!monthly) {
        monthly = {
          id: `demo-fee-${effectiveMediumId}-${competencia}`,
          medium_id: effectiveMediumId,
          competencia,
          vencimento_dia: targetMed.vencimentoDia || 10,
          valor_total: targetMed.valorPadrao || 100,
          valor_pago: 0,
          status: 'pendente',
          pagamentos_mensalidade: []
        };
        records.push(monthly);
      }
      if (!Array.isArray(monthly.pagamentos_mensalidade)) monthly.pagamentos_mensalidade = [];
      const validatedAmount = monthly.pagamentos_mensalidade
        .filter((payment) => (payment.status_validacao || 'validado') === 'validado')
        .reduce((sum, payment) => sum + Number(payment.valor || 0), 0);
      const paidBefore = Math.min(
        Number(monthly.valor_total || 0),
        Math.max(Number(monthly.valor_pago || 0), validatedAmount)
      );
      const wasPaid = Number(monthly.valor_total || 0) > 0 && paidBefore >= Number(monthly.valor_total || 0);
      monthly.pagamentos_mensalidade.unshift({
        id: `demo-payment-${Date.now()}`,
        mensalidade_id: monthly.id,
        medium_id: effectiveMediumId,
        valor: amount,
        forma_pagamento: forma,
        data_pagamento: paymentDate,
        observacoes: observacao || '',
        comprovante_url: comprovanteUrl || null,
        status_validacao: 'validado'
      });
      monthly.valor_pago = Math.min(Number(monthly.valor_total || 0), paidBefore + amount);
      monthly.status = monthly.valor_pago >= Number(monthly.valor_total || 0) ? 'pago' : 'parcial';
      if (!wasPaid && monthly.status === 'pago') {
        store.state.adminStats.mensalidadesPagas += 1;
        store.state.adminStats.mensalidadesPendentes = Math.max(0, store.state.adminStats.mensalidadesPendentes - 1);
      }
      store.state.adminStats.totalRecebidoMes += amount;
      store.save();
      return { ok: true };
    }

    const obsWithMember =
      isAdmin && targetMed && targetMed.id !== user.uid
        ? `${targetMed.nome}${observacao ? ` — ${observacao}` : ''}`
        : observacao;

    const ok = store.registerFeePayment(competencia, valor, forma, obsWithMember, {
      comprovanteUrl,
      comprovanteNome,
      statusValidacao: isAdmin ? 'validado' : file ? 'pendente' : 'validado'
    });

    return ok ? { ok: true } : { ok: false, error: 'Valor inválido ou mensalidade já quitada.' };
  },

  async validatePayment(competencia, pagamentoId, statusValidacao) {
    const fee = store.state.mensalidades[competencia];
    const pag = fee?.pagamentos?.find((p) => p.id === pagamentoId) || null;
    const adminRows = Array.isArray(store.state.adminMensalidadesList) ? store.state.adminMensalidadesList : [];
    const adminRow =
      adminRows.find(
        (row) => row.competencia === competencia && (row.pagamentos_mensalidade || []).some((p) => p.id === pagamentoId)
      ) ||
      adminRows.find((row) => (row.pagamentos_mensalidade || []).some((p) => p.id === pagamentoId)) ||
      null;
    const adminPag = adminRow?.pagamentos_mensalidade?.find((p) => p.id === pagamentoId) || null;

    if (!pag && !adminPag) return { ok: false, error: 'Pagamento não encontrado.' };
    if (store.state.user?.perfil !== 'admin') {
      return { ok: false, error: 'Somente a Administração pode validar pagamentos.' };
    }

    const targetAmount = Number((pag || adminPag)?.valor || 0);
    const prevStatus = (pag || adminPag)?.status_validacao;

    const client = getSupabaseClient();
    if (client) {
      const { error } = await client
        .from('pagamentos_mensalidade')
        .update({
          status_validacao: statusValidacao,
          validado_por: store.state.user?.uid,
          validado_em: new Date().toISOString()
        })
        .eq('id', pagamentoId);
      if (error) return { ok: false, error: error.message };
    }

    if (pag && fee) {
      pag.status_validacao = statusValidacao;
      if (statusValidacao === 'validado' && prevStatus !== 'validado') {
        fee.valorPago = Math.min(fee.valorTotal, Number(fee.valorPago || 0) + targetAmount);
        pag.descricao = fee.valorPago >= fee.valorTotal ? 'Quitação validada' : 'Pagamento parcial validado';
        store.state.adminStats.totalRecebidoMes += targetAmount;
      } else if (statusValidacao === 'rejeitado') {
        pag.descricao = 'Comprovante recusado pela Direção';
      }
      const restante = Math.max(0, fee.valorTotal - fee.valorPago);
      fee.status = restante === 0 ? 'pago' : fee.valorPago > 0 ? 'parcial' : 'pendente';
    }

    if (adminRow && adminPag) {
      adminPag.status_validacao = statusValidacao;
      if (statusValidacao === 'validado' && prevStatus !== 'validado') {
        adminRow.valor_pago = Math.min(Number(adminRow.valor_total || 0), Number(adminRow.valor_pago || 0) + targetAmount);
        if (!pag) store.state.adminStats.totalRecebidoMes += targetAmount;
      } else if (statusValidacao === 'rejeitado') {
        adminPag.observacoes = adminPag.observacoes || 'Comprovante recusado pela Direção';
      }
      const rowTotal = Number(adminRow.valor_total || 0);
      const rowPaid = Number(adminRow.valor_pago || 0);
      adminRow.status = rowTotal > 0 && rowPaid >= rowTotal ? 'pago' : rowPaid > 0 ? 'parcial' : 'pendente';
    }

    store.recomputeAdminStats();
    store.save();
    return { ok: true };
  },


  async uploadCalendarEventImage(file) {
    if (!file || !Object.prototype.hasOwnProperty.call(EVENT_IMAGE_EXTENSIONS, file.type)) {
      return { ok: false, error: 'Selecione uma imagem JPG, PNG ou WEBP.' };
    }
    if (file.size <= 0 || file.size > EVENT_IMAGE_MAX_SIZE) {
      return { ok: false, error: 'A imagem do evento deve ter até 5 MB.' };
    }

    const client = getSupabaseClient();
    if (!client) return { ok: false, error: 'Supabase não configurado. A imagem não foi enviada.' };

    const suffix =
      globalThis.crypto?.randomUUID?.() ||
      `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
    const path = `eventos/${suffix}.${EVENT_IMAGE_EXTENSIONS[file.type]}`;
    let uploadResult;
    try {
      uploadResult = await client.storage.from(EVENT_IMAGES_BUCKET).upload(path, file, {
        cacheControl: '3600',
        contentType: file.type,
        upsert: false
      });
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'Não foi possível enviar a imagem do evento.' };
    }
    if (uploadResult.error) {
      return { ok: false, error: uploadResult.error.message || 'Não foi possível enviar a imagem do evento.' };
    }

    let imageUrl = '';
    try {
      imageUrl = client.storage.from(EVENT_IMAGES_BUCKET).getPublicUrl(path).data?.publicUrl || '';
    } catch (error) {
      const cleanup = await this.removeCalendarEventImage(path);
      const message =
        error instanceof Error ? error.message : 'Não foi possível obter o endereço da imagem.';
      return {
        ok: false,
        error: cleanup.ok
          ? message
          : `${message} O arquivo enviado também não pôde ser removido: ${cleanup.error}`
      };
    }
    if (!imageUrl) {
      const cleanup = await this.removeCalendarEventImage(path);
      return {
        ok: false,
        error: cleanup.ok
          ? 'O Supabase não retornou o endereço público da imagem.'
          : `O Supabase não retornou o endereço público da imagem; também não foi possível remover o arquivo enviado: ${cleanup.error}`
      };
    }
    return { ok: true, path, url: imageUrl };
  },

  async removeCalendarEventImage(path) {
    if (!path) return { ok: true };
    const client = getSupabaseClient();
    if (!client) return { ok: false, error: 'Supabase não configurado; o arquivo não foi removido.' };
    try {
      const { error } = await client.storage.from(EVENT_IMAGES_BUCKET).remove([path]);
      return error
        ? { ok: false, error: error.message || 'Não foi possível remover a imagem antiga.' }
        : { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'Não foi possível remover a imagem antiga.' };
    }
  },

  async createCalendarEvent({
    data,
    titulo,
    horario,
    tipo,
    descricao,
    visibilidade,
    imagemFile = null,
    imagemProporcao = '16:9'
  }) {
    const eventVisibility = visibilidade || 'publico';
    if (imagemFile && eventVisibility !== 'publico') {
      return { ok: false, error: 'A imagem pública só pode ser adicionada a eventos com visibilidade pública.' };
    }

    const client = getSupabaseClient();
    let uploadedImage = null;
    if (imagemFile) {
      const upload = await this.uploadCalendarEventImage(imagemFile);
      if (!upload.ok) return upload;
      uploadedImage = upload;
    }

    const record = {
      id: `ev-${Date.now()}`,
      data,
      titulo: titulo.trim(),
      horario: (horario || '').trim(),
      tipo: tipo || 'gira',
      descricao: (descricao || '').trim(),
      visibilidade: eventVisibility,
      imagemPath: uploadedImage?.path || '',
      imagemUrl: uploadedImage?.url || '',
      imagemProporcao: normalizeEventImageRatio(imagemProporcao)
    };

    if (client) {
      const { data: inserted, error } = await client
        .from('eventos_calendario')
        .insert({
          data: record.data,
          titulo: record.titulo,
          horario: record.horario,
          tipo: record.tipo,
          descricao: record.descricao,
          visibilidade: record.visibilidade,
          imagem_path: record.imagemPath || null,
          imagem_proporcao: record.imagemProporcao
        })
        .select('*')
        .single();
      if (error) {
        const cleanup = uploadedImage
          ? await this.removeCalendarEventImage(uploadedImage.path)
          : { ok: true };
        return {
          ok: false,
          error: cleanup.ok
            ? error.message
            : `${error.message} A imagem enviada também não pôde ser removida: ${cleanup.error}`
        };
      }
      Object.assign(record, mapCalendarEvent(inserted, client));
    }

    store.state.eventos.push(record);
    store.state.eventos.sort((a, b) => a.data.localeCompare(b.data));
    store.save();
    return { ok: true, record };
  },

  async updateCalendarEvent(
    id,
    { data, titulo, horario, tipo, descricao, visibilidade, imagemFile = null, imagemProporcao = '16:9' }
  ) {
    const record = store.state.eventos.find((event) => event.id === id);
    if (!record) return { ok: false, error: 'Evento não encontrado.' };

    const eventVisibility = visibilidade || 'publico';
    if (imagemFile && eventVisibility !== 'publico') {
      return { ok: false, error: 'A imagem pública só pode ser adicionada a eventos com visibilidade pública.' };
    }

    const client = getSupabaseClient();
    let uploadedImage = null;
    if (imagemFile) {
      const upload = await this.uploadCalendarEventImage(imagemFile);
      if (!upload.ok) return upload;
      uploadedImage = upload;
    }
    const oldImagePath = record.imagemPath || '';
    const removeOldImage = eventVisibility !== 'publico' && Boolean(oldImagePath);
    const imagePath = uploadedImage?.path || (removeOldImage ? '' : oldImagePath);
    const imageRatio = normalizeEventImageRatio(imagemProporcao);
    const updates = {
      data,
      titulo: titulo.trim(),
      horario: (horario || '').trim(),
      tipo: tipo || 'gira',
      descricao: (descricao || '').trim(),
      visibilidade: eventVisibility,
      imagem_path: imagePath || null,
      imagem_proporcao: imageRatio
    };

    if (client) {
      const { data: updated, error } = await client
        .from('eventos_calendario')
        .update(updates)
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error || !updated) {
        const cleanup = uploadedImage
          ? await this.removeCalendarEventImage(uploadedImage.path)
          : { ok: true };
        const message = error?.message || 'Evento não encontrado ou sem permissão para editá-lo.';
        return {
          ok: false,
          error: cleanup.ok
            ? message
            : `${message} A nova imagem enviada também não pôde ser removida: ${cleanup.error}`
        };
      }
    }

    Object.assign(record, {
      data: updates.data,
      titulo: updates.titulo,
      horario: updates.horario,
      tipo: updates.tipo,
      descricao: updates.descricao,
      visibilidade: updates.visibilidade,
      imagemPath: imagePath,
      imagemUrl: uploadedImage?.url || (imagePath ? record.imagemUrl || '' : ''),
      imagemProporcao: imageRatio
    });
    const warnings = [];
    if (oldImagePath && (uploadedImage || removeOldImage)) {
      const cleanup = await this.removeCalendarEventImage(oldImagePath);
      if (!cleanup.ok) warnings.push(`A imagem do evento foi atualizada, mas o arquivo antigo não pôde ser removido: ${cleanup.error}`);
    }
    const queueSession = store.getFilaGiraSessoes().find((session) => session.eventoId === id);
    if (queueSession) {
      queueSession.titulo = updates.titulo;
      queueSession.data = updates.data;
      if (client) {
        const { data: queueUpdated, error: queueError } = await client
          .from('fila_gira_sessoes')
          .update({ titulo_gira: updates.titulo, data_gira: updates.data })
          .eq('evento_id', id)
          .select('id')
          .maybeSingle();
        if (queueError || !queueUpdated) {
          warnings.push(`Evento atualizado, mas a data/título da fila não foi sincronizada: ${queueError?.message || 'fila vinculada não encontrada.'}`);
        }
      }
    }
    store.state.eventos.sort((a, b) => a.data.localeCompare(b.data));
    store.save();
    return { ok: true, record, warning: warnings.join(' ') };
  },

  async deleteCalendarEvent(id) {
    const event = store.state.eventos.find((item) => item.id === id);
    if (!event) return { ok: false, error: 'Evento não encontrado.' };

    const client = getSupabaseClient();
    if (client) {
      const { data: deleted, error } = await client
        .from('eventos_calendario')
        .delete()
        .eq('id', id)
        .select('id');
      if (error) return { ok: false, error: error.message };
      if (!deleted?.length) return { ok: false, error: 'Evento não encontrado ou sem permissão para excluí-lo.' };
    }

    let warning = '';
    if (event.imagemPath) {
      const cleanup = await this.removeCalendarEventImage(event.imagemPath);
      if (!cleanup.ok) warning = `Evento excluído, mas a imagem não pôde ser removida: ${cleanup.error}`;
    }

    store.state.eventos = store.state.eventos.filter((event) => event.id !== id);
    store.getFilaGiraSessoes()
      .filter((session) => session.eventoId === id)
      .forEach((session) => {
        session.eventoId = '';
      });
    store.save();
    return { ok: true, warning };
  },

  async createComunicado({ titulo, resumo, imagem, visibilidade }) {
    const hoje = new Date().toISOString().slice(0, 10);
    const record = {
      id: `com-${Date.now()}`,
      titulo: titulo.trim(),
      resumo: resumo.trim(),
      data: hoje,
      imagem: (imagem || '').trim() || './assets/gira-cafe.svg',
      visibilidade: visibilidade || 'mediuns'
    };

    const client = getSupabaseClient();
    if (client) {
      const { data: inserted, error } = await client
        .from('comunicados')
        .insert({
          titulo: record.titulo,
          resumo: record.resumo,
          data_publicacao: record.data,
          imagem_url: record.imagem,
          visibilidade: record.visibilidade
        })
        .select()
        .single();
      if (error) return { ok: false, error: error.message };
      if (inserted) record.id = inserted.id;
    }

    store.state.comunicados.unshift(record);
    store.save();
    return { ok: true, record };
  },

  async logApostilaAccess(apostilaId, acao = 'leitura_online') {
    const user = store.state.user;
    if (!user) return;
    const entry = {
      id: `log-${Date.now()}`,
      apostila_id: apostilaId,
      medium_id: user.uid,
      acao,
      user_agent: navigator.userAgent.slice(0, 120),
      created_at: new Date().toISOString()
    };
    const client = getSupabaseClient();
    if (client) {
      const { data } = await client
        .from('apostilas_logs_acesso')
        .insert({
          apostila_id: apostilaId,
          medium_id: user.uid,
          acao,
          user_agent: entry.user_agent
        })
        .select()
        .single();
      if (data) entry.id = data.id;
    }
    store.state.apostilasLogs = [entry, ...(store.state.apostilasLogs || [])].slice(0, 100);
    store.save();
  },

  async addDiarioEntry({ data_gira, linha, entidade, orientacoes, firmezas }) {
    const user = store.state.user;
    if (!user) return { ok: false, error: 'Usuário não autenticado.' };
    const record = {
      id: `dia-${Date.now()}`,
      medium_id: user.uid,
      data_gira,
      linha: linha.trim(),
      entidade: (entidade || '').trim(),
      orientacoes: orientacoes.trim(),
      firmezas: (firmezas || '').trim(),
      created_at: new Date().toISOString()
    };
    const client = getSupabaseClient();
    if (client) {
      const { data, error } = await client
        .from('diario_espiritual_entries')
        .insert({
          medium_id: user.uid,
          data_gira: record.data_gira,
          linha: record.linha,
          entidade: record.entidade,
          orientacoes: record.orientacoes,
          firmezas: record.firmezas
        })
        .select()
        .single();
      if (error) return { ok: false, error: error.message };
      if (data) record.id = data.id;
    }
    store.state.diarioEntries = [record, ...(store.state.diarioEntries || [])];
    store.save();
    return { ok: true, record };
  },

  async deleteDiarioEntry(entryId) {
    const user = store.state.user;
    if (!user) return { ok: false, error: 'Usuário não autenticado.' };
    const client = getSupabaseClient();
    if (client) {
      const { error } = await client
        .from('diario_espiritual_entries')
        .delete()
        .eq('id', entryId)
        .eq('medium_id', user.uid);
      if (error) return { ok: false, error: error.message };
    }
    store.state.diarioEntries = (store.state.diarioEntries || []).filter((e) => e.id !== entryId);
    store.save();
    return { ok: true };
  },

  async addFluxoCaixaEntry({ tipo, categoria, descricao, valor, data, fundo_terreno }) {
    const user = store.state.user;
    if (!user || user.perfil !== 'admin') return { ok: false, error: 'Acesso exclusivo da Direção.' };
    const record = {
      id: `cx-${Date.now()}`,
      tipo,
      categoria: categoria.trim(),
      descricao: descricao.trim(),
      valor: Number(valor),
      data,
      fundo_terreno: Boolean(fundo_terreno)
    };
    const client = getSupabaseClient();
    if (client) {
      const { data: inserted, error } = await client
        .from('fluxo_caixa')
        .insert({
          tipo: record.tipo,
          categoria: record.categoria,
          descricao: record.descricao,
          valor: record.valor,
          data: record.data,
          fundo_terreno: record.fundo_terreno,
          registrado_por: user.uid
        })
        .select()
        .single();
      if (error) return { ok: false, error: error.message };
      if (inserted) record.id = inserted.id;
    }
    store.state.fluxoCaixa = [record, ...(store.state.fluxoCaixa || [])];
    if (record.tipo === 'entrada') {
      store.state.adminStats.totalRecebidoMes += record.valor;
    }
    store.save();
    return { ok: true, record };
  },

  async createEscalaLimpeza({ data, turno, setor, voluntarios, observacoes }) {
    const user = store.state.user;
    if (!user || user.perfil !== 'admin') return { ok: false, error: 'Acesso exclusivo da Direção.' };
    const record = {
      id: `esc-${Date.now()}`,
      data,
      turno: turno.trim(),
      setor: setor.trim(),
      voluntarios: Array.isArray(voluntarios)
        ? voluntarios
        : String(voluntarios || '')
            .split(',')
            .map((v) => v.trim())
            .filter(Boolean),
      observacoes: (observacoes || '').trim()
    };
    const client = getSupabaseClient();
    if (client) {
      const { data: inserted, error } = await client
        .from('escalas_limpeza')
        .insert({
          data: record.data,
          turno: record.turno,
          setor: record.setor,
          voluntarios: record.voluntarios,
          observacoes: record.observacoes
        })
        .select()
        .single();
      if (error) return { ok: false, error: error.message };
      if (inserted) record.id = inserted.id;
    }
    store.state.escalasLimpeza = [...(store.state.escalasLimpeza || []), record].sort((a, b) =>
      a.data.localeCompare(b.data)
    );
    store.save();
    return { ok: true, record };
  },

  async registerPushSubscription() {
    if (!('Notification' in window)) {
      return { ok: false, error: 'Este navegador não suporta notificações push.' };
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      return { ok: false, error: 'Permissão de notificação negada no navegador.' };
    }
    store.state.pushEnabled = true;
    store.save();

    const user = store.state.user;
    const client = getSupabaseClient();
    if (client && user && 'serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          const json = sub.toJSON();
          await client.from('push_subscriptions').upsert(
            {
              profile_id: user.uid,
              endpoint: json.endpoint,
              p256dh: json.keys?.p256dh || '',
              auth_key: json.keys?.auth || '',
              user_agent: navigator.userAgent.slice(0, 120)
            },
            { onConflict: 'endpoint' }
          );
        }
      } catch {
        // Permissão local concedida mesmo sem VAPID key configurada
      }
    }
    return { ok: true };
  },

  async saveSpiritualDiary(diarioText) {
    const user = store.state.user;
    if (!user) return { ok: false, error: 'Usuário não autenticado.' };

    const client = getSupabaseClient();
    if (client) {
      const { error } = await client
        .from('profiles')
        .update({ diario_espiritual: diarioText })
        .eq('id', user.uid);
      if (error) return { ok: false, error: error.message };
    }

    user.diario_espiritual = diarioText;
    const med = store.state.mediums.find((m) => m.id === user.uid);
    if (med) med.diario_espiritual = diarioText;
    store.save();
    return { ok: true };
  },

  async sendDirectionMessage({ tipo, assunto, mensagem }) {
    const user = store.state.user;
    if (!user) return { ok: false, error: 'Usuário não autenticado.' };

    const record = {
      id: `msg-${Date.now()}`,
      remetente_id: user.uid,
      remetente_nome: user.nome,
      tipo,
      assunto: assunto.trim(),
      mensagem: mensagem.trim(),
      resposta_direcao: null,
      respondido_em: null,
      created_at: new Date().toISOString()
    };

    const client = getSupabaseClient();
    if (client) {
      const { data, error } = await client
        .from('mensagens_direcao')
        .insert({
          remetente_id: user.uid,
          tipo,
          assunto: record.assunto,
          mensagem: record.mensagem
        })
        .select()
        .single();
      if (error) return { ok: false, error: error.message };
      if (data) record.id = data.id;
    }

    store.state.mensagensDirecao.unshift(record);
    store.save();
    return { ok: true, record };
  },

  parseBankStatementFile(fileName, contentText) {
    const lower = (fileName || '').toLowerCase();
    const transactions = [];

    if (lower.endsWith('.ofx') || contentText.includes('<OFX>') || contentText.includes('<STMTTRN>')) {
      const blocks = contentText.split(/<STMTTRN>/i).slice(1);
      blocks.forEach((rawBlock, idx) => {
        const dtMatch = rawBlock.match(/<DTPOSTED>([^<\r\n]+)/i);
        const amtMatch = rawBlock.match(/<TRNAMT>([^<\r\n]+)/i);
        const memoMatch = rawBlock.match(/<(?:MEMO|NAME)>([^<\r\n]+)/i);
        const fitMatch = rawBlock.match(/<FITID>([^<\r\n]+)/i);

        const rawDate = (dtMatch?.[1] || '').trim().slice(0, 8);
        const isoDate =
          rawDate.length === 8
            ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
            : new Date().toISOString().slice(0, 10);
        const amount = parseFloat((amtMatch?.[1] || '0').replace(',', '.'));
        const desc = (memoMatch?.[1] || `Transação OFX #${idx + 1}`).trim();
        if (!Number.isNaN(amount) && amount !== 0) {
          const fitId = (fitMatch?.[1] || `${isoDate}|${amount}|${desc}`).trim();
          const hash = `ofx:${fitId}`;
          transactions.push({
            hash,
            data: isoDate,
            descricao: desc,
            valor: amount,
            tipoMovimento: amount >= 0 ? 'credito' : 'debito'
          });
        }
      });
      return transactions;
    }

    const lines = contentText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return [];

    const delim = lines[0].includes(';') ? ';' : ',';
    const splitCsvLine = (line) => {
      const out = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === delim && !inQuotes) {
          out.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      out.push(cur.trim());
      return out;
    };

    const firstCols = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
    const hasHeader = firstCols.some((c) =>
      ['data', 'date', 'dt', 'descricao', 'descrição', 'historico', 'histórico', 'memo', 'valor', 'amount'].includes(c)
    );
    const dataLines = hasHeader ? lines.slice(1) : lines;

    const normalizeDate = (raw) => {
      const s = (raw || '').replace(/['"]/g, '').trim();
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
      const br = s.match(/^(\d{2})[/-](\d{2})[/-](\d{4})/);
      if (br) return `${br[3]}-${br[2]}-${br[1]}`;
      return new Date().toISOString().slice(0, 10);
    };

    const parseAmount = (raw) => {
      let s = (raw || '').replace(/['"R$\s]/g, '');
      if (!s) return NaN;
      if (s.includes(',') && s.includes('.')) {
        s = s.replace(/\./g, '').replace(',', '.');
      } else if (s.includes(',')) {
        s = s.replace(',', '.');
      }
      return parseFloat(s);
    };

    dataLines.forEach((line, idx) => {
      const cols = splitCsvLine(line);
      if (cols.length < 2) return;
      const isoDate = normalizeDate(cols[0]);
      let amount = NaN;
      let valIdx = -1;
      for (let i = cols.length - 1; i >= 1; i -= 1) {
        const parsed = parseAmount(cols[i]);
        if (!Number.isNaN(parsed) && parsed !== 0) {
          amount = parsed;
          valIdx = i;
          break;
        }
      }
      if (Number.isNaN(amount)) return;

      const descCols = cols.filter((_, i) => i !== 0 && i !== valIdx);
      const desc = descCols.join(' - ').replace(/^["']|["']$/g, '').trim() || `Lançamento CSV #${idx + 1}`;
      const hash = `csv:${isoDate}|${amount}|${desc}|${idx}`;
      transactions.push({
        hash,
        data: isoDate,
        descricao: desc,
        valor: amount,
        tipoMovimento: amount >= 0 ? 'credito' : 'debito'
      });
    });

    return transactions;
  },

  suggestMediumForTransaction(descricao, mediums = store.state.mediums) {
    const normDesc = (descricao || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    for (const m of mediums || []) {
      const tokens = (m.nome || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .split(/\s+/)
        .filter((t) => t.length >= 4);
      if (tokens.some((tok) => normDesc.includes(tok))) {
        return m;
      }
    }
    return null;
  },

  async reconcileStatementEntry(payload) {
    if (store.state.user?.perfil !== 'admin') {
      return { ok: false, error: 'Apenas a Direção pode conciliar extratos.' };
    }
    const res = store.reconciliarExtratoItem(payload);
    if (!res.ok) return res;

    const client = getSupabaseClient();
    const user = store.state.user;
    if (client && user) {
      try {
        await client.from('conciliacao_extrato_log').insert({
          hash_transacao: payload.txHash,
          data_transacao: payload.data || new Date().toISOString().slice(0, 10),
          descricao: payload.descricao || '',
          valor: Number(payload.valor || 0),
          tipo_movimento: Number(payload.valor || 0) >= 0 ? 'credito' : 'debito',
          acao_aplicada: payload.acao,
          importado_por: user.uid
        });
        if (payload.acao === 'fluxo_caixa') {
          const amt = Math.abs(Number(payload.valor || 0));
          const cat = payload.categoria || (Number(payload.valor) >= 0 ? 'Doações e Eventos' : 'Manutenção e Materiais');
          await client.from('fluxo_caixa').insert({
            tipo: Number(payload.valor) >= 0 ? 'entrada' : 'saida',
            categoria: cat,
            descricao: payload.descricao || 'Conciliação OFX/CSV',
            valor: amt,
            data: payload.data || new Date().toISOString().slice(0, 10),
            fundo_terreno: cat.toLowerCase().includes('terreno'),
            registrado_por: user.uid
          });
        }
      } catch (err) {
        console.warn('Falha ao persistir log de conciliação no Supabase:', err);
      }
    }
    return { ok: true };
  },

  async triggerLocalSystemNotification({ title, body, url = './index.html' }) {
    if (!store.state.pushEnabled || !('Notification' in window) || Notification.permission !== 'granted') {
      return false;
    }
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(title, {
          body,
          icon: './assets/logo-tupta.svg',
          badge: './assets/logo-tupta.svg',
          data: { url }
        });
        return true;
      }
      new Notification(title, { body, icon: './assets/logo-tupta.svg' });
      return true;
    } catch {
      return false;
    }
  },

  async dispatchNotification({ destinatarioId = null, categoria = 'geral', titulo, mensagem, rotaDestino = 'medium-home', sendPush = true }) {
    if (store.state.user?.perfil !== 'admin') {
      return { ok: false, error: 'Apenas a Direção pode disparar notificações.' };
    }
    const record = store.adicionarNotificacaoApp({
      destinatarioId,
      categoria,
      titulo,
      mensagem,
      rotaDestino
    });
    if (!record) return { ok: false, error: 'Preencha título e mensagem da notificação.' };

    const client = getSupabaseClient();
    if (client) {
      try {
        await client.from('notificacoes_app').insert({
          destinatario_id: destinatarioId,
          categoria,
          titulo: record.titulo,
          mensagem: record.mensagem,
          rota_destino: rotaDestino,
          lida: false
        });
      } catch (err) {
        console.warn('Falha ao persistir notificação no Supabase:', err);
      }
    }

    if (sendPush) {
      await this.triggerLocalSystemNotification({
        title: `TUPTA — ${record.titulo}`,
        body: record.mensagem
      });
    }
    return { ok: true, record };
  },

  async saveReminderRule(chave, patch) {
    if (store.state.user?.perfil !== 'admin') {
      return { ok: false, error: 'Apenas a Direção pode alterar regras de lembretes.' };
    }
    const updated = store.atualizarRegraLembrete(chave, patch);
    if (!updated) return { ok: false, error: 'Regra de lembrete não encontrada.' };
    const client = getSupabaseClient();
    const user = store.state.user;
    if (client && user) {
      try {
        await client.from('lembretes_regras').upsert(
          {
            chave: updated.chave,
            titulo: updated.titulo,
            descricao: updated.descricao,
            antecedencia_dias: Number(updated.antecedenciaDias ?? 1),
            ativo: Boolean(updated.ativo),
            updated_by: user.uid,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'chave' }
        );
      } catch (err) {
        console.warn('Falha ao salvar regra de lembrete no Supabase:', err);
      }
    }
    return { ok: true, rule: updated };
  },

  async savePresencaGira(payload) {
    const record = store.registrarPresencaGira(payload);
    if (!record) return { ok: false, error: 'Dados inválidos para registro de presença.' };
    const client = getSupabaseClient();
    const user = store.state.user;
    if (client && user) {
      try {
        await client.from('presenca_giras').upsert(
          {
            data_gira: record.dataGira,
            titulo_gira: record.tituloGira,
            medium_id: record.mediumId,
            status: record.status,
            justificativa: record.justificativa,
            registrado_por: user.uid
          },
          { onConflict: 'data_gira,titulo_gira,medium_id' }
        );
      } catch (err) {
        console.warn('Falha ao persistir presença no Supabase:', err);
      }
    }
    return { ok: true, record };
  },

  async createBanhoErvas(payload) {
    const record = store.adicionarBanhoErvas(payload);
    if (!record) return { ok: false, error: 'Preencha nome, ervas e modo de preparo.' };
    const client = getSupabaseClient();
    const user = store.state.user;
    if (client && user) {
      try {
        await client.from('banho_ervas_catalogo').insert({
          nome: record.nome,
          finalidade: record.finalidade,
          orixas_linhas: record.orixasLinhas,
          ervas: record.ervas,
          preparo: record.preparo,
          restricoes: record.restricoes,
          visibilidade: record.visibilidade,
          criado_por: user.uid
        });
      } catch (err) {
        console.warn('Falha ao salvar banho/ervas no Supabase:', err);
      }
    }
    return { ok: true, record };
  },

  async saveFilaGiraSession(sessionData) {
    const user = store.state.user;
    if (user?.perfil !== 'admin') {
      return { ok: false, error: 'Somente a Administração pode criar filas.' };
    }
    const client = getSupabaseClient();
    const record = {
      evento_id: sessionData.eventoId || null,
      titulo_gira: String(sessionData.titulo || 'Gira da Casa').trim(),
      data_gira: sessionData.data || new Date().toISOString().slice(0, 10),
      status: 'aberta',
      hora_abertura: sessionData.horaAbertura || null,
      hora_fechamento: sessionData.horaFechamento || null,
      cambono_id: sessionData.cambonoId || null,
      limite_online_hora: sessionData.horaFechamento || sessionData.limiteOnline || '19:30',
      limite_presencial_hora: sessionData.horaFechamento || sessionData.limitePresencial || '20:00',
      aberta_por: user.uid
    };

    let id = `sess-${Date.now()}`;
    if (client) {
      const { data, error } = await client
        .from('fila_gira_sessoes')
        .insert(record)
        .select('*')
        .single();
      if (error) return { ok: false, error: error.message };
      id = data.id;
    }

    const session = store.abrirSessaoFilaGira({
      id,
      eventoId: sessionData.eventoId || '',
      titulo: record.titulo_gira,
      data: record.data_gira,
      horaAbertura: sessionData.horaAbertura || '',
      horaFechamento: sessionData.horaFechamento || '',
      cambonoId: sessionData.cambonoId || '',
      limiteOnline: record.limite_online_hora,
      limitePresencial: record.limite_presencial_hora
    });
    return { ok: true, session, localOnlyWarning: !client };
  },

  async setFilaGiraSessionStatus(sessionId, status) {
    const user = store.state.user;
    if (user?.perfil !== 'admin' || !['aberta', 'encerrada'].includes(status)) {
      return { ok: false, error: 'Apenas a Administração pode alterar o estado da fila.' };
    }
    const session = store.getFilaGiraSessoes().find((item) => item.id === sessionId);
    if (!session) return { ok: false, error: 'Sessão da fila não encontrada.' };
    const client = getSupabaseClient();
    if (client) {
      const { data, error } = await client
        .from('fila_gira_sessoes')
        .update({ status })
        .eq('id', sessionId)
        .select('id')
        .maybeSingle();
      if (error) return { ok: false, error: error.message };
      if (!data) return { ok: false, error: 'Sessão não encontrada ou sem permissão.' };
    }

    session.status = status;
    if (store.state.filaGira.sessaoAtiva?.id === sessionId) {
      store.state.filaGira.sessaoAtiva.status = status;
    }
    store.save();
    return { ok: true };
  },

  async addFilaGiraEntidade({ sessaoId = store.state.filaGira?.sessaoAtiva?.id, ...entData }) {
    const user = store.state.user;
    const session = store.getFilaGiraSessoes().find((item) => item.id === sessaoId);
    const canManage =
      user?.perfil === 'admin' ||
      (user?.role === 'medium' && user.uid === session?.cambonoId && user.status === 'ativo');
    const nome = String(entData.nome || '').trim();
    if (!canManage) return { ok: false, error: 'Somente a Administração ou o cambono responsável pode editar as entidades.' };
    if (!nome) return { ok: false, error: 'Informe o nome da entidade.' };
    if (!session) return { ok: false, error: 'Sessão da fila não encontrada.' };

    const client = getSupabaseClient();
    let entity;
    if (client) {
      const { data, error } = await client
        .from('fila_gira_entidades')
        .insert({
          sessao_id: sessaoId,
          nome_entidade: nome,
          linha_trabalho: String(entData.linha || '').trim(),
          medium_responsavel: String(entData.mediumResponsavel || '').trim(),
          ativa: true
        })
        .select('*')
        .single();
      if (error) return { ok: false, error: error.message };
      entity = mapQueueEntity(data);
    } else {
      entity = {
        id: `ent-${Date.now()}-${Math.floor(Math.random() * 100)}`,
        sessaoId,
        nome,
        linha: String(entData.linha || '').trim(),
        mediumResponsavel: String(entData.mediumResponsavel || '').trim(),
        ativa: true
      };
    }
    if (!entity) return { ok: false, error: 'Não foi possível cadastrar a entidade.' };
    store.state.filaGira.entidades.push(entity);
    store.save();
    return { ok: true, entidade: entity, localOnlyWarning: !client };
  },

  async enqueueConsulenteFilaGira({
    sessaoId = store.state.filaGira?.sessaoAtiva?.id,
    consulenteNome,
    canal = 'online',
    observacao = '',
    entidadeId = null
  }) {
    const session = store.getFilaGiraSessoes().find((item) => item.id === sessaoId);
    if (!session || !store.isFilaGiraSessionOpen(session)) {
      return { ok: false, error: 'A fila não está aberta neste horário.' };
    }
    const user = store.state.user;
    const canManage =
      user?.perfil === 'admin' ||
      (user?.role === 'medium' && user.uid === session.cambonoId && user.status === 'ativo');
    if (canal === 'presencial' && !canManage) {
      return { ok: false, error: 'Somente a Administração ou o cambono responsável pode registrar atendimentos presenciais.' };
    }
    const nome = String(consulenteNome || '').trim();
    if (!nome) return { ok: false, error: 'Informe o nome do consulente.' };
    if (entidadeId && !store.state.filaGira.entidades.some((item) => item.id === entidadeId && item.sessaoId === sessaoId)) {
      return { ok: false, error: 'A entidade selecionada não pertence a esta fila.' };
    }

    const currentEntries = store.state.filaGira.atendimentos.filter((entry) => entry.sessaoId === sessaoId);
    const nextOrder = Math.max(0, ...currentEntries.map((entry) => Number(entry.ordem || 0))) + 1;
    const client = getSupabaseClient();
    let item;
    if (client) {
      const attendance = {
        sessao_id: sessaoId,
        entidade_id: entidadeId || null,
        consulente_nome: nome,
        canal_origem: canal,
        status: 'aguardando',
        observacao_cambono: String(observacao || '').trim()
      };
      const insertQuery = client.from('fila_gira_atendimentos').insert(attendance);
      if (canManage) {
        const { data, error } = await insertQuery.select('*').single();
        if (error) return { ok: false, error: error.message };
        item = mapQueueAttendance(data);
      } else {
        const { error } = await insertQuery;
        if (error) return { ok: false, error: error.message };
        item = {
          id: `at-local-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          sessaoId,
          consulenteNome: nome,
          canal,
          entidadeId: entidadeId || null,
          status: 'aguardando',
          observacao: String(observacao || '').trim(),
          ordem: nextOrder,
          criadoEm: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
        };
      }
    } else {
      const now = new Date();
      item = {
        id: `at-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        sessaoId,
        consulenteNome: nome,
        canal,
        entidadeId: entidadeId || null,
        status: 'aguardando',
        observacao: String(observacao || '').trim(),
        ordem: nextOrder,
        criadoEm: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      };
    }
    if (!item) return { ok: false, error: 'Não foi possível incluir o consulente na fila.' };
    store.state.filaGira.atendimentos.push(item);
    store.save();
    return { ok: true, item };
  },

  async updateFilaGiraAttendance(attendanceId, patch = {}) {
    const item = store.state.filaGira.atendimentos.find((entry) => entry.id === attendanceId);
    const session = item && store.getFilaGiraSessoes().find((entry) => entry.id === item.sessaoId);
    const user = store.state.user;
    const canManage =
      user?.perfil === 'admin' ||
      (user?.role === 'medium' && user.uid === session?.cambonoId && user.status === 'ativo');
    if (!item || !session) return { ok: false, error: 'Atendimento ou sessão não encontrados.' };
    if (!canManage) return { ok: false, error: 'Somente a Administração ou o cambono responsável pode atualizar esta fila.' };

    const updates = {};
    if (patch.status && ['aguardando', 'em_atendimento', 'finalizado'].includes(patch.status)) {
      updates.status = patch.status;
      updates.chamado_em = patch.status === 'em_atendimento' ? new Date().toISOString() : null;
      updates.finalizado_em = patch.status === 'finalizado' ? new Date().toISOString() : null;
    }
    if (patch.entidadeId !== undefined) {
      if (patch.entidadeId && !store.state.filaGira.entidades.some((entity) => entity.id === patch.entidadeId && entity.sessaoId === item.sessaoId)) {
        return { ok: false, error: 'A entidade selecionada não pertence a esta fila.' };
      }
      updates.entidade_id = patch.entidadeId || null;
    }
    if (Object.keys(updates).length === 0) return { ok: false, error: 'Nenhuma alteração válida foi informada.' };

    const client = getSupabaseClient();
    if (client) {
      const { data, error } = await client
        .from('fila_gira_atendimentos')
        .update(updates)
        .eq('id', attendanceId)
        .select('*')
        .maybeSingle();
      if (error) return { ok: false, error: error.message };
      if (!data) return { ok: false, error: 'Atendimento não encontrado ou sem permissão.' };
      Object.assign(item, mapQueueAttendance(data));
    } else {
      if (updates.status) {
        item.status = updates.status;
        item.chamadoEm = updates.chamado_em || '';
        item.finalizadoEm = updates.finalizado_em || '';
      }
      if (updates.entidade_id !== undefined) item.entidadeId = updates.entidade_id;
    }
    store.save();
    return { ok: true };
  },

  async replyDirectionMessage(msgId, resposta) {
    const msg = store.state.mensagensDirecao.find((m) => m.id === msgId);
    if (!msg) return { ok: false, error: 'Mensagem não encontrada.' };

    const now = new Date().toISOString();
    const client = getSupabaseClient();
    if (client) {
      const { error } = await client
        .from('mensagens_direcao')
        .update({ resposta_direcao: resposta.trim(), respondido_em: now })
        .eq('id', msgId);
      if (error) return { ok: false, error: error.message };
    }

    msg.resposta_direcao = resposta.trim();
    msg.respondido_em = now;
    store.save();
    return { ok: true };
  }
};
