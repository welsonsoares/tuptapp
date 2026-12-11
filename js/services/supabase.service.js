import { getSupabaseClient, isSupabaseConfigured } from '../supabase-config.js';
import { store } from '../store.js';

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

  async syncPublicData() {
    const client = getSupabaseClient();
    if (!client) return;

    const [{ data: eventos }, { data: comunicados }] = await Promise.all([
      client.from('eventos_calendario').select('*').eq('visibilidade', 'publico').order('data'),
      client.from('comunicados').select('*').eq('visibilidade', 'publico').order('data_publicacao', { ascending: false })
    ]);

    if (Array.isArray(eventos) && eventos.length > 0) {
      store.state.eventos = eventos.map((e) => ({
        id: e.id,
        data: e.data,
        titulo: e.titulo,
        horario: e.horario || '',
        tipo: e.tipo || 'gira',
        visibilidade: e.visibilidade || 'publico',
        descricao: e.descricao || ''
      }));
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

    const results = await Promise.all(queries);
    const [evRes, comRes, obrRes, termRes, apRes, msgRes, mensRes, apPdfRes, apLibRes, profRes, preRes, barcRes] = results;

    if (Array.isArray(evRes?.data)) {
      store.state.eventos = evRes.data.map((e) => ({
        id: e.id,
        data: e.data,
        titulo: e.titulo,
        horario: e.horario || '',
        tipo: e.tipo || 'gira',
        visibilidade: e.visibilidade || 'publico',
        descricao: e.descricao || ''
      }));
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

    store.save();
  },

  async submitPreCadastro({ nome, telefone, email, mensagem }) {
    const client = getSupabaseClient();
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

  async toggleMediumStatus(mediumId) {
    const target = store.state.mediums.find((m) => m.id === mediumId);
    if (!target) return { ok: false, error: 'Médium não encontrado.' };

    const nextStatus = target.status === 'ativo' ? 'inativo' : 'ativo';
    const client = getSupabaseClient();
    if (client) {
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

  async saveMediumDetails(mediumId, updates) {
    const target = store.state.mediums.find((m) => m.id === mediumId);
    if (!target) return { ok: false, error: 'Médium não encontrado.' };

    const client = getSupabaseClient();
    if (client) {
      const { error } = await client
        .from('profiles')
        .update({
          nome: updates.nome,
          telefone: updates.telefone,
          funcao_casa: updates.funcao,
          valor_mensalidade: Number(updates.valorPadrao || 100),
          vencimento_dia: Number(updates.vencimentoDia || 10),
          orixas_guias: updates.orixas_guias || target.orixas_guias || {}
        })
        .eq('id', mediumId);
      if (error) return { ok: false, error: error.message };
    }

    Object.assign(target, updates);
    store.save();
    return { ok: true };
  },

  async addMediumLocalOrPre({ nome, email, telefone, funcao, role = 'pre_medium', valorPadrao = 100 }) {
    const item = {
      id: `med-${Date.now()}`,
      nome: nome.trim(),
      email: (email || '').trim(),
      telefone: (telefone || '').trim(),
      data_nascimento: '',
      sexo: '',
      role,
      status: 'ativo',
      funcao: funcao.trim() || (role === 'pre_medium' ? 'Pré-Médium' : 'Médium de Corrente'),
      orixas_guias: {},
      diario_espiritual: '',
      valorPadrao: Number(valorPadrao || 100),
      vencimentoDia: 10
    };
    store.state.mediums.unshift(item);
    store.recomputeAdminStats();
    store.save();
    return { ok: true, item };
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

    if (client) {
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
    if (client) {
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
    if (!comprovanteUrl) return '';
    if (comprovanteUrl.startsWith('blob:') || comprovanteUrl.startsWith('data:') || comprovanteUrl.startsWith('http')) {
      return comprovanteUrl;
    }
    const client = getSupabaseClient();
    if (!client) return '';
    const { data } = await client.storage
      .from('comprovantes-pix')
      .createSignedUrl(comprovanteUrl, 300);
    return data?.signedUrl || '';
  },

  async registerPaymentWithReceipt({ competencia, valor, forma, observacao, file, targetMediumId = '' }) {
    const user = store.state.user;
    if (!user) return { ok: false, error: 'Usuário não autenticado.' };

    const isAdmin = user.perfil === 'admin';
    const effectiveMediumId = isAdmin && targetMediumId ? targetMediumId : user.uid;
    const targetMed = store.state.mediums.find((m) => m.id === effectiveMediumId);

    let comprovanteUrl = '';
    let comprovanteNome = file?.name || '';
    const client = getSupabaseClient();

    if (client && file) {
      const ext = (file.name.split('.').pop() || 'png').toLowerCase();
      const filePath = `${effectiveMediumId}/${competencia}-${Date.now()}.${ext}`;
      const { error: upError } = await client.storage
        .from('comprovantes-pix')
        .upload(filePath, file, { contentType: file.type || 'application/octet-stream', upsert: false });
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
        valor: Number(valor),
        forma_pagamento: forma,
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
    const pag = fee?.pagamentos.find((p) => p.id === pagamentoId);
    if (!pag) return { ok: false, error: 'Pagamento não encontrado.' };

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

    const prevStatus = pag.status_validacao;
    pag.status_validacao = statusValidacao;
    if (statusValidacao === 'validado' && prevStatus !== 'validado') {
      fee.valorPago = Math.min(fee.valorTotal, fee.valorPago + pag.valor);
      pag.descricao = fee.valorPago >= fee.valorTotal ? 'Quitação validada' : 'Pagamento parcial validado';
      store.state.adminStats.totalRecebidoMes += pag.valor;
    } else if (statusValidacao === 'rejeitado') {
      pag.descricao = 'Comprovante recusado pela Direção';
    }
    const restante = Math.max(0, fee.valorTotal - fee.valorPago);
    fee.status = restante === 0 ? 'pago' : fee.valorPago > 0 ? 'parcial' : 'pendente';
    if (Array.isArray(store.state.adminMensalidadesList)) {
      store.state.adminMensalidadesList.forEach((row) => {
        const match = (row.pagamentos_mensalidade || []).find((p) => p.id === pagamentoId);
        if (match) {
          match.status_validacao = statusValidacao;
          if (statusValidacao === 'validado' && prevStatus !== 'validado') {
            row.valor_pago = Math.min(Number(row.valor_total || 0), Number(row.valor_pago || 0) + pag.valor);
          }
        }
      });
    }
    store.recomputeAdminStats();
    store.save();
    return { ok: true };
  },


  async createCalendarEvent({ data, titulo, horario, tipo, descricao, visibilidade }) {
    const record = {
      id: `ev-${Date.now()}`,
      data,
      titulo: titulo.trim(),
      horario: (horario || '').trim(),
      tipo: tipo || 'gira',
      descricao: (descricao || '').trim(),
      visibilidade: visibilidade || 'publico'
    };

    const client = getSupabaseClient();
    if (client) {
      const { data: inserted, error } = await client
        .from('eventos_calendario')
        .insert({
          data: record.data,
          titulo: record.titulo,
          horario: record.horario,
          tipo: record.tipo,
          descricao: record.descricao,
          visibilidade: record.visibilidade
        })
        .select()
        .single();
      if (error) return { ok: false, error: error.message };
      if (inserted) record.id = inserted.id;
    }

    store.state.eventos.push(record);
    store.state.eventos.sort((a, b) => a.data.localeCompare(b.data));
    store.save();
    return { ok: true, record };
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
