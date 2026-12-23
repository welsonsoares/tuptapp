import { initializeSupabase, isSupabaseConfigured } from './supabase-config.js';

const STORAGE_KEY = 'tupta_app_demo_v2';
const IMPORTANT_DATE_TITLE_PREFIX = /^Data importante\s*[—–-]\s*/i;

export function cleanCalendarEventTitle(title) {
  return String(title || '').replace(IMPORTANT_DATE_TITLE_PREFIX, '');
}

const importantDates2027 = [
  ['2027-01-01', 'Ano-Novo — Homenagem a Oxalá', 'Homenagem a Oxalá.'],
  ['2027-01-06', 'Dia de Reis', 'Data ligada a Oxalá.'],
  ['2027-01-14', 'Lavagem do Bonfim', 'Senhor do Bonfim e Oxalá.'],
  ['2027-01-20', 'Dia de Oxóssi', 'Sincretismo com São Sebastião.'],
  ['2027-01-21', 'Combate à Intolerância Religiosa', ''],
  ['2027-02-02', 'Dia de Iemanjá', 'Nossa Senhora dos Navegantes.'],
  ['2027-02-10', 'Início da Quaresma', 'Período de recolhimento em alguns terreiros.'],
  ['2027-03-19', 'Xangô Agodô', 'Sincretismo com São José.'],
  ['2027-03-26', 'Sexta-feira Santa', 'Dia de reflexão.'],
  ['2027-03-27', 'Sábado de Aleluia', 'Encerramento do recolhimento.'],
  ['2027-03-28', 'Páscoa', 'Renovação espiritual.'],
  ['2027-04-19', 'Dia de Logunedé', 'São Expedito em algumas tradições.'],
  ['2027-04-23', 'Dia de Ogum', 'Sincretismo com São Jorge.'],
  ['2027-05-13', 'Dia dos Pretos-Velhos', 'Memória da Abolição.'],
  ['2027-05-24', 'Dia do Povo Cigano', 'Homenagens a Santa Sara Kali.'],
  ['2027-05-27', 'Homenagens a Oxóssi', 'Corpus Christi.'],
  ['2027-05-30', 'Dia de Obá', "Sincretismo com Santa Joana d'Arc."],
  ['2027-06-13', 'Homenagens a Exu', 'Santo Antônio.'],
  ['2027-06-13', 'Ogum — tradição baiana', 'Santo Antônio.'],
  ['2027-06-24', 'Dia de Xangô', 'São João Batista.'],
  ['2027-06-29', 'Homenagens a Xangô', 'São Pedro.'],
  ['2027-07-02', 'Dia dos Caboclos', 'Independência da Bahia.'],
  ['2027-07-02', 'Homenagens aos Boiadeiros', ''],
  ['2027-07-07', 'Dia de Zé Pelintra', 'Linha dos Malandros.'],
  ['2027-07-14', 'Dia de Oxum', 'Nossa Senhora do Carmo.'],
  ['2027-07-22', 'Homenagens às Pombagiras', 'Maria Padilha.'],
  ['2027-07-26', 'Dia de Nanã', "Sant'Ana."],
  ['2027-08-15', 'Homenagens a Iemanjá', 'Nossa Senhora da Assunção.'],
  ['2027-08-16', 'Dia de Obaluaiê e Omolu', 'São Roque.'],
  ['2027-08-24', 'Dia de Oxumarê', 'São Bartolomeu.'],
  ['2027-09-27', 'Dia dos Erês', 'Ibejis — São Cosme e São Damião.'],
  ['2027-09-29', 'Dia de São Miguel Arcanjo', 'Devoção em algumas casas.'],
  ['2027-09-30', 'Dia de Xangô', 'São Jerônimo.'],
  ['2027-10-05', 'Dia de Ossaim', 'Orixá das ervas e folhas.'],
  ['2027-10-07', 'Homenagens aos Pretos-Velhos', 'Nossa Senhora do Rosário.'],
  ['2027-10-12', 'Dia de Oxum', 'Nossa Senhora Aparecida.'],
  ['2027-10-28', 'Homenagens a Zé Pelintra', 'Linha dos Malandros.'],
  ['2027-11-02', 'Dia das Almas', 'Finados — Pretos-Velhos e Omolu.'],
  ['2027-11-15', 'Dia Nacional da Umbanda', 'Celebração da religião.'],
  ['2027-11-20', 'Dia da Consciência Negra', 'Ancestralidade e resistência.'],
  ['2027-11-25', 'Dia dos Baianos e Baianas', 'Tradição de algumas casas.'],
  ['2027-12-04', 'Dia de Iansã', 'Santa Bárbara.'],
  ['2027-12-08', 'Dia de Oxum e Iemanjá', 'Nossa Senhora da Conceição.'],
  ['2027-12-13', 'Dia de Exu', 'Santa Luzia.'],
  ['2027-12-15', 'Homenagens aos Marinheiros', ''],
  ['2027-12-17', 'Dia de Omolu', 'São Lázaro.'],
  ['2027-12-25', 'Dia de Oxalá', 'Natal.'],
  ['2027-12-31', 'Homenagens a Iemanjá', 'Réveillon.']
].map(([data, titulo, descricao], index) => ({
  id: `ev-2027-important-${String(index + 1).padStart(2, '0')}`,
  data,
  titulo,
  horario: '',
  tipo: 'evento',
  visibilidade: 'publico',
  descricao
}));

const initialSeed = {
  user: null, // { uid, nome, email, perfil: 'admin' | 'medium', role: 'consulente' | 'pre_medium' | 'medium' | 'admin', status: 'ativo' | 'inativo', funcaoCasa, telefone, data_nascimento, endereco, cep, sexo, orixas_guias, diario_espiritual }
  selectedCompetencia: '2026-11',
  selectedCalendarMonth: '2026-11',
  selectedCalendarDay: 15,
  apostilasPdf: [
    {
      id: 'ap-pdf-1',
      slug: 'iniciantes',
      titulo: 'Apostila de Estudo para Médiuns Iniciantes',
      subtitulo: 'Fundamentos da Umbanda, raízes Bantu e Gêge, Orixás, Sete Linhas, velas, guias e conduta.',
      arquivo_path: 'apostila-iniciantes.pdf',
      total_paginas: 54,
      ordem: 1,
      ativo: true
    },
    {
      id: 'ap-pdf-2',
      slug: 'desenvolvimento',
      titulo: 'Apostila para Médiuns em Desenvolvimento',
      subtitulo: 'Abertura de trabalhos, cruzamento da banda, pontos cantados, banhos de descarrego e preceitos.',
      arquivo_path: 'apostila-desenvolvimento.pdf',
      total_paginas: 61,
      ordem: 2,
      ativo: true
    },
    {
      id: 'ap-pdf-3',
      slug: 'limpeza',
      titulo: 'Passo a Passo de Limpeza da T.U.P.T.A.',
      subtitulo: 'Escala de quartas e sábados e procedimentos ritualísticos de limpeza por setor do terreiro.',
      arquivo_path: 'apostila-limpeza.pdf',
      total_paginas: 11,
      ordem: 3,
      ativo: true
    }
  ],
  apostilasLiberacoes: [
    { id: 'lib-demo-1', apostila_id: 'ap-pdf-1', medium_id: 'med-1', liberado_em: '2026-11-15T10:00:00Z' },
    { id: 'lib-demo-2', apostila_id: 'ap-pdf-2', medium_id: 'med-1', liberado_em: '2026-11-15T10:00:00Z' },
    { id: 'lib-demo-3', apostila_id: 'ap-pdf-1', medium_id: 'med-2', liberado_em: '2026-11-15T10:00:00Z' }
  ],
  apostilasLogs: [
    {
      id: 'log-demo-1',
      apostila_id: 'ap-pdf-1',
      medium_id: 'med-1',
      acao: 'leitura_online',
      user_agent: 'Chrome Mobile / Android',
      created_at: '2026-11-22T20:15:00Z'
    },
    {
      id: 'log-demo-2',
      apostila_id: 'ap-pdf-1',
      medium_id: 'med-1',
      acao: 'download_pdf',
      user_agent: 'Chrome Mobile / Android',
      created_at: '2026-11-22T20:18:00Z'
    }
  ],
  diarioEntries: [
    {
      id: 'dia-demo-1',
      medium_id: 'med-1',
      data_gira: '2026-11-21',
      linha: 'Caboclos',
      entidade: 'Caboclo Pena Branca',
      orientacoes: 'Firmeza firme na mata. Orientou manter o banho de alecrim e guiné antes das giras de quarta-feira.',
      firmezas: 'Vela verde no Congá e banho de ervas frescas'
    }
  ],
  fluxoCaixa: [
    {
      id: 'cx-1',
      tipo: 'entrada',
      categoria: 'Mensalidades',
      descricao: 'Arrecadação mensalidades Novembro/2026',
      valor: 1800,
      data: '2026-11-10',
      fundo_terreno: false
    },
    {
      id: 'cx-2',
      tipo: 'entrada',
      categoria: 'Evento Beneficente',
      descricao: 'Roda de Samba & Feijoada Pró-Terreno',
      valor: 1450,
      data: '2026-11-15',
      fundo_terreno: true
    },
    {
      id: 'cx-3',
      tipo: 'entrada',
      categoria: 'Doação Pix',
      descricao: 'Doações avulsas consulentes (Fundo Terreno)',
      valor: 620,
      data: '2026-11-20',
      fundo_terreno: true
    },
    {
      id: 'cx-4',
      tipo: 'saida',
      categoria: 'Manutenção & Velas',
      descricao: 'Compra de velas palito, velas de 7 dias, pemba e ervas',
      valor: 430,
      data: '2026-11-12',
      fundo_terreno: false
    }
  ],
  fundoTerrenoMeta: 25000,
  escalasLimpeza: [
    {
      id: 'esc-1',
      data: '2026-11-28',
      turno: 'Sábado · 13h00',
      setor: 'Congá, Tronqueira e Salão Principal',
      voluntarios: ['Ana Clara Souza', 'Carlos Eduardo Lima'],
      observacoes: 'Seguir ordem da Apostila 3 (do Congá para a porta de entrada).'
    },
    {
      id: 'esc-2',
      data: '2026-12-02',
      turno: 'Quarta-feira · 13h00',
      setor: 'Cozinha, Banheiros e Área Externa',
      voluntarios: ['Mariana Oliveira', 'João Pedro Santos'],
      observacoes: 'Conferir estoque de material de limpeza antes de encerrar.'
    }
  ],
  pushEnabled: false,
  notificacoesApp: [
    {
      id: 'notif-1',
      destinatarioId: null,
      categoria: 'gira',
      titulo: 'Lembrete de Gira e Escala',
      mensagem: 'Confira sua escala de trabalho e prepare seu banho de firmeza antes da gira.',
      rotaDestino: 'calendar',
      lida: false,
      criadoEm: 'Hoje'
    },
    {
      id: 'notif-2',
      destinatarioId: null,
      categoria: 'mensalidade',
      titulo: 'Vencimento da Mensalidade',
      mensagem: 'O vencimento regular da mensalidade da casa ocorre todo dia 10. Evite atrasos.',
      rotaDestino: 'fee-details',
      lida: false,
      criadoEm: 'Automático'
    }
  ],
  lembretesRegras: [
    {
      id: 'regra-mensalidade',
      chave: 'mensalidade_vencimento',
      titulo: 'Aviso de Vencimento de Mensalidade',
      descricao: 'Notifica médiuns ativos com mensalidade em aberto antes e no dia do vencimento.',
      antecedenciaDias: 3,
      ativo: true
    },
    {
      id: 'regra-gira',
      chave: 'gira_escala_proxima',
      titulo: 'Lembrete de Gira & Escala de Trabalho',
      descricao: 'Envia alerta automático antes das giras confirmadas no calendário da casa.',
      antecedenciaDias: 1,
      ativo: true
    },
    {
      id: 'regra-comunicado',
      chave: 'comunicado_push',
      titulo: 'Push Imediato em Novos Comunicados',
      descricao: 'Dispara notificação local/push sempre que a direção publica um novo comunicado.',
      antecedenciaDias: 0,
      ativo: true
    }
  ],
  houseConfig: {
    pixKey: 'pix@tupta.org.br',
    pixBeneficiario: 'Tenda de Umbanda Pai Tomé das Almas',
    pixEventoBeneficente: 'Feijoada & Roda de Samba Pró-Terreno TUPTA',
    endereco: 'ADE Q 4 Conjunto D Lote 12, Pró-DF - PSUL - Ceilandia',
    horariosGiras: 'Quartas e Sábados · Portões abertos às 18h30 · Início da Gira às 19h00',
    boasVindasPublica:
      'Seja bem-vindo(a) à Tenda de Umbanda Pai Tomé das Almas. Nossa casa é um espaço de caridade gratuita, respeito, acolhimento e fé nos Orixás e Guias de Luz.',
    vestimentaRegras: [
      'Consulentes e visitantes devem priorizar roupas brancas ou em tons claros, confortáveis e discretas.',
      'Evitar roupas curtas, decotes acentuados, transparências ou peças pretas/escuras durante as giras de caridade.',
      'Ao entrar no espaço sagrado de atendimento, retirar calçados quando orientado pelos cambones.',
      'Mantenha o celular no silencioso e preserve o recolhimento e respeito durante os pontos e passes.'
    ]
  },
  mediums: [
    {
      id: 'demo-admin',
      nome: 'Pai Felipe de Oxalá',
      email: 'admin@tupta.org.br',
      telefone: '(11) 99999-0001',
      data_nascimento: '1985-04-12',
      sexo: 'Masculino',
      role: 'admin',
      status: 'ativo',
      funcao: 'Dirigente / Pai de Santo',
      orixas_guias: { frente: 'Oxalá', junto: 'Ogum', guiaChefe: 'Pai Tomé das Almas' },
      diario_espiritual: 'Anotações de condução da corrente e firmeza de congá.',
      valorPadrao: 100,
      vencimentoDia: 10
    },
    {
      id: 'med-1',
      nome: 'Ana Clara Souza',
      email: 'anaclara@tupta.org.br',
      telefone: '(11) 98888-1122',
      data_nascimento: '1993-08-19',
      sexo: 'Feminino',
      role: 'medium',
      status: 'ativo',
      funcao: 'Cambone',
      orixas_guias: { frente: 'Iansã', junto: 'Oxóssi', guiaChefe: 'Vó Maria Conga' },
      diario_espiritual: 'Desenvolvimento firme com Caboclo Pena Branca na última quarta-feira.',
      valorPadrao: 100,
      vencimentoDia: 10
    },
    {
      id: 'med-2',
      nome: 'Carlos Eduardo Lima',
      email: 'carlos@tupta.org.br',
      telefone: '(11) 97777-2233',
      data_nascimento: '1989-02-05',
      sexo: 'Masculino',
      role: 'medium',
      status: 'ativo',
      funcao: 'Médium de Corrente',
      orixas_guias: { frente: 'Ogum', junto: 'Xangô', guiaChefe: 'Caboclo Sete Flechas' },
      diario_espiritual: '',
      valorPadrao: 100,
      vencimentoDia: 10
    },
    {
      id: 'med-3',
      nome: 'Mariana Oliveira',
      email: 'mariana@tupta.org.br',
      telefone: '(11) 96666-3344',
      data_nascimento: '1996-11-23',
      sexo: 'Feminino',
      role: 'medium',
      status: 'ativo',
      funcao: 'Ogã',
      orixas_guias: { frente: 'Oxum', junto: 'Oxóssi', guiaChefe: 'Cabocla Jurema' },
      diario_espiritual: '',
      valorPadrao: 100,
      vencimentoDia: 10
    },
    {
      id: 'med-4',
      nome: 'João Pedro Santos',
      email: 'joaopedro@tupta.org.br',
      telefone: '(11) 95555-4455',
      data_nascimento: '2000-06-14',
      sexo: 'Masculino',
      role: 'pre_medium',
      status: 'ativo',
      funcao: 'Pré-Médium (Barco de Búzios)',
      orixas_guias: { frente: 'A confirmar nos búzios', junto: '', guiaChefe: '' },
      diario_espiritual: '',
      valorPadrao: 100,
      vencimentoDia: 10
    },
    {
      id: 'med-5',
      nome: 'Fernanda Ribeiro',
      email: 'fernanda@tupta.org.br',
      telefone: '(11) 94444-5566',
      data_nascimento: '1991-01-30',
      sexo: 'Feminino',
      role: 'medium',
      status: 'inativo',
      funcao: 'Médium de Corrente',
      orixas_guias: { frente: 'Iemanjá', junto: 'Oxalá', guiaChefe: 'Marinheiro Zé' },
      diario_espiritual: 'Histórico preservado durante afastamento temporário.',
      valorPadrao: 100,
      vencimentoDia: 10
    }
  ],
  preCadastros: [
    {
      id: 'pre-1',
      nome: 'Beatriz Almeida',
      telefone: '(11) 98123-4567',
      email: 'beatriz.almeida@exemplo.com',
      mensagem: 'Frequento as giras há 6 meses e gostaria de participar do próximo barco de búzios.',
      status: 'pendente',
      created_at: '2026-11-18T14:20:00Z'
    },
    {
      id: 'pre-2',
      nome: 'Rafael Costa',
      telefone: '(11) 98234-5678',
      email: 'rafael.costa@exemplo.com',
      mensagem: 'Tenho interesse em iniciar meu desenvolvimento mediúnico na casa.',
      status: 'em_barco',
      created_at: '2026-11-10T10:15:00Z'
    }
  ],
  barcos: [
    {
      id: 'barco-1',
      nome_barco: 'Barco de Dezembro / 2026',
      data_jogo: '2026-12-12',
      valor: 250,
      lista_materiais: '1 metro de morim branco, 2 velas brancas de 7 dias, 1 sabão da costa, toalha branca de rosto.',
      status: 'aberto',
      participantes: [
        {
          id: 'bp-1',
          barco_id: 'barco-1',
          profile_id: 'med-4',
          pre_cadastro_id: null,
          nome: 'João Pedro Santos',
          valor_pago: 250,
          confirmado: true
        },
        {
          id: 'bp-2',
          barco_id: 'barco-1',
          profile_id: null,
          pre_cadastro_id: 'pre-2',
          nome: 'Rafael Costa',
          valor_pago: 125,
          confirmado: false
        }
      ]
    }
  ],
  obrigacoes: [
    {
      id: 'obr-1',
      medium_id: 'med-1',
      tipo: 'buzios',
      data_realizacao: '2024-05-18',
      observacoes: 'Jogo inicial com Pai Felipe — confirmação de Iansã na frente.',
      registrado_por: 'demo-admin'
    },
    {
      id: 'obr-2',
      medium_id: 'med-1',
      tipo: 'anjo_guarda',
      data_realizacao: '2024-09-07',
      observacoes: 'Firmeza de Anjo da Guarda realizada com êxito.',
      registrado_por: 'demo-admin'
    },
    {
      id: 'obr-3',
      medium_id: 'demo-medium',
      tipo: 'buzios',
      data_realizacao: '2025-03-15',
      observacoes: 'Jogo de entrada na corrente mediúnica.',
      registrado_por: 'demo-admin'
    },
    {
      id: 'obr-4',
      medium_id: 'demo-medium',
      tipo: 'batismo',
      data_realizacao: '2025-11-20',
      observacoes: 'Batismo na corrente do TUPTA.',
      registrado_por: 'demo-admin'
    }
  ],
  termosAssinados: [
    {
      id: 'termo-1',
      profile_id: 'med-1',
      tipo_termo: 'lgpd_sigilo',
      aceito: true,
      assinatura_url: '',
      user_agent: 'Demo Browser',
      assinado_em: '2026-01-15T19:30:00Z'
    }
  ],
  apostilaConteudos: [
    {
      id: 'ap-1',
      categoria: 'fundamentos',
      titulo: 'Os Sete Princípios da Corrente do TUPTA',
      conteudo:
        'A corrente mediúnica sustenta-se na disciplina, humildade, caridade gratuita, sigilo absoluto sobre os atendimentos, pontualidade nas giras, preparo espiritual prévio e respeito à hierarquia da casa.\n\nNenhum ensinamento interno deve ser reproduzido ou compartilhado fora da corrente autorizada.',
      ordem: 1
    },
    {
      id: 'ap-2',
      categoria: 'fundamentos',
      titulo: 'Conduta no Congá e Preparação Pré-Gira',
      conteudo:
        'Antes de adentrar o Congá, recomenda-se abster-se de álcool e carnes vermelhas nas 24h anteriores, vestir traje branco limpo e passado, higienizar-se com banho de ervas indicado pela direção e bater cabeça com concentração.',
      ordem: 2
    },
    {
      id: 'ap-3',
      categoria: 'pontos',
      titulo: 'Ponto de Abertura e Saudação a Pai Tomé',
      conteudo:
        'Eu abro a nossa gira com Deus e Nossa Senhora,\nEu abro a nossa gira, Samborê Pemba, folha da Jurema.\n\nPai Tomé das Almas vem nos abençoar,\nTrazendo paz, firmeza e luz pro nosso congá.',
      ordem: 1
    },
    {
      id: 'ap-4',
      categoria: 'pontos',
      titulo: 'Ponto de Defumação da Casa',
      conteudo:
        'Defuma com as ervas da Jurema,\nDefuma com arruda e guiné,\nBenjoin, alecrim e alfazema,\nVamos defumar filhos de fé.',
      ordem: 2
    },
    {
      id: 'ap-5',
      categoria: 'ervas_banhos',
      titulo: 'Banho de Descarrego (Limpeza Energética)',
      conteudo:
        'Ervas: Arruda, Guiné, Espada-de-São-Jorge e Alecrim.\n\nPreparo: Macerar as ervas frescas em água fria ou morna com concentração e oração. Após o banho de higiene normal, despejar do pescoço para baixo (nunca na cabeça sem orientação direta do Pai de Santo).',
      ordem: 1
    },
    {
      id: 'ap-6',
      categoria: 'ervas_banhos',
      titulo: 'Banho de Energização e Acalento (Oxalá / Oxum)',
      conteudo:
        'Ervas: Folhas de Boldo (Tapete de Oxalá), Manjericão, Alfazema e pétalas de Rosa Branca.\n\nIndicado antes de trabalhos de desenvolvimento mediúnico para trazer serenidade, clareza mental e equilíbrio vibratório.',
      ordem: 2
    },
    {
      id: 'ap-7',
      categoria: 'orixas',
      titulo: 'Oxalá — Fé, Paz e Equilíbrio da Tenda',
      conteudo:
        'Oxalá é o Orixá maior da criação, associado à paz, à paciência e à luz branca que unifica todas as linhas de trabalho da Umbanda. Sua saudação na casa é "Êpa Babá!".',
      ordem: 1
    },
    {
      id: 'ap-8',
      categoria: 'orixas',
      titulo: 'Pretos Velhos — Humildade e Sabedoria das Almas',
      conteudo:
        'Linha de trabalho regida sob a irradiação de Pai Tomé das Almas e demais Pretos e Pretas Velhas. Ensinam o perdão, a paciência, a firmeza silenciosa e o poder da oração simples. Saudação: "Adorei as Almas!".',
      ordem: 2
    }
  ],
  mensagensDirecao: [
    {
      id: 'msg-1',
      remetente_id: 'demo-medium',
      remetente_nome: 'Médium',
      tipo: 'duvida_pai',
      assunto: 'Dúvida sobre banho antes da gira de sábado',
      mensagem: 'Bênção, Pai Felipe! Posso tomar banho de manjericão com alecrim antes da gira de sábado?',
      resposta_direcao: 'Deus te abençoe! Pode sim, do pescoço para baixo com muita calma e oração. Axé!',
      respondido_em: '2026-11-14T15:00:00Z',
      created_at: '2026-11-14T11:30:00Z'
    }
  ],
  adminStats: {
    mediunsAtivos: 24,
    mensalidadesPagas: 18,
    mensalidadesPendentes: 6,
    totalRecebidoMes: 1800
  },
  adminMensalidadesList: [],
  mensalidades: {
    '2026-11': {
      competencia: '2026-11',
      vencimentoDia: 10,
      valorTotal: 100,
      valorPago: 50,
      status: 'pendente',
      observacoes: 'Pagamento parcial de R$ 50,00 realizado em 12/11. Restam R$ 50,00 para quitação!',
      pagamentos: [
        {
          id: 'pag-1',
          data: '2026-11-12',
          valor: 50,
          descricao: 'Pagamento parcial',
          forma: 'Pix',
          comprovante_url: '',
          comprovante_nome: 'comprovante-nov-parcial.png',
          status_validacao: 'validado'
        }
      ]
    },
    '2026-10': {
      competencia: '2026-10',
      vencimentoDia: 10,
      valorTotal: 100,
      valorPago: 100,
      status: 'pago',
      observacoes: 'Mensalidade de Outubro quitada integralmente.',
      pagamentos: [
        {
          id: 'pag-0',
          data: '2026-10-09',
          valor: 100,
          descricao: 'Quitação integral',
          forma: 'Pix',
          comprovante_url: '',
          comprovante_nome: 'comprovante-out.pdf',
          status_validacao: 'validado'
        }
      ]
    }
  },
  eventos: [
    {
      id: 'ev-1',
      data: '2026-11-04',
      titulo: 'Gira de Preto Velho',
      horario: 'A partir das 19h',
      tipo: 'gira',
      visibilidade: 'publico',
      descricao: 'Gira aberta ao público com atendimento dos Pretos Velhos. Traje branco para a corrente.'
    },
    {
      id: 'ev-2',
      data: '2026-11-15',
      titulo: 'Reunião Administrativa',
      horario: 'Às 18h',
      tipo: 'reuniao',
      visibilidade: 'mediuns',
      descricao: 'Alinhamento mensal da diretoria e organização das giras de encerramento do ano.'
    },
    {
      id: 'ev-3',
      data: '2026-11-28',
      titulo: 'Gira de Quimbanda',
      horario: 'A partir das 19h',
      tipo: 'gira',
      visibilidade: 'publico',
      descricao: 'Trabalho com Exus e Pombagiras. Chegada dos médiuns às 18h para preparação.'
    },
    {
      id: 'ev-4',
      data: '2026-12-06',
      titulo: 'Feijoada Beneficente & Roda de Samba Pró-Terreno',
      horario: 'Das 12h às 18h',
      tipo: 'gira',
      visibilidade: 'publico',
      descricao: 'Evento beneficente aberto à comunidade para arrecadação em prol do terreno próprio do TUPTA.'
    },
    ...importantDates2027
  ],
  presencaGiras: [
    {
      id: 'pres-1',
      dataGira: '2026-12-05',
      tituloGira: 'Gira de Caboclos',
      mediumId: 'med-1',
      status: 'presente',
      justificativa: ''
    },
    {
      id: 'pres-2',
      dataGira: '2026-12-05',
      tituloGira: 'Gira de Caboclos',
      mediumId: 'med-2',
      status: 'presente',
      justificativa: ''
    },
    {
      id: 'pres-3',
      dataGira: '2026-12-05',
      tituloGira: 'Gira de Caboclos',
      mediumId: 'med-3',
      status: 'justificado',
      justificativa: 'Viagem familiar comunicada à direção'
    }
  ],
  banhoErvas: [
    {
      id: 'banho-1',
      nome: 'Banho de Descarrego e Limpeza Profunda',
      finalidade: 'descarrego',
      orixasLinhas: 'Ogum • Pretos Velhos • Exu',
      ervas: 'Arruda, Guiné, Espada-de-São-Jorge e Alecrim',
      preparo: 'Macerar as ervas frescas em 2 litros de água morna, coar e despejar do pescoço para baixo após o banho higiênico.',
      restricoes: 'Não jogar na cabeça (Ori). Evitar uso contínuo sem orientação.',
      visibilidade: 'mediuns'
    },
    {
      id: 'banho-2',
      nome: 'Banho de Equilíbrio e Clareza Mental',
      finalidade: 'equilibrio',
      orixasLinhas: 'Oxalá • Iemanjá',
      ervas: 'Alfazema, Boldo (Tapete-de-Oxalá) e Camomila',
      preparo: 'Quinar o boldo em água natural e acrescentar infusão morna de alfazema e camomila. Pode ser banhado da cabeça aos pés.',
      restricoes: 'Permitido no Ori (cabeça) por conter apenas ervas frias/mornas.',
      visibilidade: 'publico'
    },
    {
      id: 'banho-3',
      nome: 'Banho de Firmeza e Vitalidade na Corrente',
      finalidade: 'firmeza',
      orixasLinhas: 'Oxóssi • Caboclos',
      ervas: 'Samambaia, Folha de Louro, Alecrim e Manjericão',
      preparo: 'Ferver levemente o louro, abafar com alecrim e manjericão frescos por 10 minutos, coar e banhar do pescoço para baixo.',
      restricoes: 'Não jogar na cabeça (Ori).',
      visibilidade: 'mediuns'
    }
  ],
  conciliacaoHashes: [],
  filaGira: {
    sessaoAtiva: {
      id: 'sess-gira-atual',
      titulo: 'Gira de Caboclos e Pretos Velhos',
      data: new Date().toISOString().slice(0, 10),
      status: 'aberta',
      eventoId: '',
      horaAbertura: '',
      horaFechamento: '',
      cambonoId: 'med-1',
      limiteOnline: '19:30',
      limitePresencial: '20:00'
    },
    sessoes: [],
    entidades: [
      { id: 'ent-1', sessaoId: 'sess-gira-atual', nome: 'Caboclo Sete Flechas', linha: 'Jurema', mediumResponsavel: 'Pai Felipe', ativa: true },
      { id: 'ent-2', sessaoId: 'sess-gira-atual', nome: 'Vovó Catarina das Almas', linha: 'Almas', mediumResponsavel: 'Júlia', ativa: true }
    ],
    atendimentos: [
      {
        id: 'at-101',
        sessaoId: 'sess-gira-atual',
        consulenteNome: 'Mariana Souza',
        canal: 'online',
        entidadeId: 'ent-1',
        status: 'em_atendimento',
        observacao: 'Consulta inicial — orientação espiritual',
        ordem: 1,
        criadoEm: '18:42'
      },
      {
        id: 'at-102',
        sessaoId: 'sess-gira-atual',
        consulenteNome: 'Roberto Alves',
        canal: 'presencial',
        entidadeId: 'ent-2',
        status: 'aguardando',
        observacao: 'Senha presencial #02',
        ordem: 2,
        criadoEm: '19:05'
      },
      {
        id: 'at-103',
        sessaoId: 'sess-gira-atual',
        consulenteNome: 'Carla Mendes',
        canal: 'online',
        entidadeId: null,
        status: 'aguardando',
        observacao: 'Aguardando alocação de guia',
        ordem: 3,
        criadoEm: '19:14'
      }
    ]
  },
  comunicados: [
    {
      id: 'com-1',
      titulo: 'Gira de Preto Velho',
      resumo: 'Dia 04/11, a partir das 19h. Contamos com a presença de todos!',
      data: '2026-11-01',
      imagem: './assets/gira-cafe.svg',
      visibilidade: 'publico'
    },
    {
      id: 'com-2',
      titulo: 'Mutirão de Limpeza do Congá',
      resumo: 'Sábado às 14h faremos a limpeza geral e organização das velas da casa.',
      data: '2026-11-10',
      imagem: './assets/banner-conga.svg',
      visibilidade: 'mediuns'
    }
  ]
};

function cloneData(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneData(initialSeed);
    const parsed = JSON.parse(raw);
    const parsedQueue = parsed.filaGira || {};
    const activeQueue = parsedQueue.sessaoAtiva || cloneData(initialSeed.filaGira.sessaoAtiva);
    const queueSessions = Array.isArray(parsedQueue.sessoes)
      ? parsedQueue.sessoes
      : activeQueue
        ? [activeQueue]
        : [];
    if (activeQueue && !queueSessions.some((session) => session.id === activeQueue.id)) {
      queueSessions.push(activeQueue);
    }
    const defaultQueueSessionId = activeQueue?.id || queueSessions[0]?.id || '';
    return {
      ...cloneData(initialSeed),
      ...parsed,
      eventos: (Array.isArray(parsed.eventos) ? parsed.eventos : cloneData(initialSeed.eventos)).map((event) => ({
        ...event,
        titulo: cleanCalendarEventTitle(event.titulo)
      })),
      houseConfig: cloneData(initialSeed.houseConfig),
      adminStats: { ...cloneData(initialSeed.adminStats), ...(parsed.adminStats || {}) },
      notificacoesApp: Array.isArray(parsed.notificacoesApp) ? parsed.notificacoesApp : cloneData(initialSeed.notificacoesApp),
      lembretesRegras: Array.isArray(parsed.lembretesRegras) ? parsed.lembretesRegras : cloneData(initialSeed.lembretesRegras),
      presencaGiras: Array.isArray(parsed.presencaGiras) ? parsed.presencaGiras : cloneData(initialSeed.presencaGiras),
      banhoErvas: Array.isArray(parsed.banhoErvas) ? parsed.banhoErvas : cloneData(initialSeed.banhoErvas),
      conciliacaoHashes: Array.isArray(parsed.conciliacaoHashes) ? parsed.conciliacaoHashes : [],
      filaGira: {
        ...cloneData(initialSeed.filaGira),
        ...parsedQueue,
        sessaoAtiva: activeQueue,
        sessoes: queueSessions,
        entidades: Array.isArray(parsedQueue.entidades)
          ? parsedQueue.entidades.map((entity) => ({ ...entity, sessaoId: entity.sessaoId || defaultQueueSessionId }))
          : cloneData(initialSeed.filaGira.entidades),
        atendimentos: Array.isArray(parsedQueue.atendimentos)
          ? parsedQueue.atendimentos.map((entry) => ({ ...entry, sessaoId: entry.sessaoId || defaultQueueSessionId }))
          : cloneData(initialSeed.filaGira.atendimentos)
      }
    };
  } catch {
    return cloneData(initialSeed);
  }
}

export const store = {
  state: loadState(),
  listeners: new Set(),

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  },

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignora erro de quota se armazenamento estiver restrito
    }
    this.listeners.forEach((fn) => fn(this.state));
  },

  getUnreadNotificationsCount() {
    const uid = this.state.user?.uid;
    return (this.state.notificacoesApp || []).filter(
      (n) => !n.lida && (!n.destinatarioId || n.destinatarioId === uid)
    ).length;
  },

  adicionarNotificacaoApp({ destinatarioId = null, categoria = 'geral', titulo, mensagem, rotaDestino = 'medium-home' }) {
    if (!(titulo || '').trim() || !(mensagem || '').trim()) return null;
    const item = {
      id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      destinatarioId,
      categoria,
      titulo: titulo.trim(),
      mensagem: mensagem.trim(),
      rotaDestino,
      lida: false,
      criadoEm: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    };
    this.state.notificacoesApp.unshift(item);
    this.save();
    return item;
  },

  marcarNotificacaoLida(id) {
    const item = (this.state.notificacoesApp || []).find((n) => n.id === id);
    if (!item) return;
    item.lida = true;
    this.save();
  },

  marcarTodasNotificacoesLidas() {
    const uid = this.state.user?.uid;
    (this.state.notificacoesApp || []).forEach((n) => {
      if (!n.destinatarioId || n.destinatarioId === uid) n.lida = true;
    });
    this.save();
  },

  atualizarRegraLembrete(chave, patch = {}) {
    const regra = (this.state.lembretesRegras || []).find((r) => r.chave === chave);
    if (!regra) return null;
    Object.assign(regra, patch);
    this.save();
    return regra;
  },

  executarVerificacaoLembretesAutomaticos() {
    const hoje = new Date();
    const hojeIso = hoje.toISOString().slice(0, 10);
    const keyExecuted = `tupta_auto_rem_${hojeIso}`;
    try {
      if (sessionStorage.getItem(keyExecuted)) return 0;
      sessionStorage.setItem(keyExecuted, '1');
    } catch {
      // ignora restrição de storage
    }

    let gerados = 0;
    const regras = this.state.lembretesRegras || [];

    // 1. Regra de Mensalidade Pendente
    const regraMens = regras.find((r) => r.chave === 'mensalidade_vencimento');
    if (regraMens?.ativo) {
      const comp = this.state.selectedCompetencia || '2026-11';
      const fee = this.state.mensalidades?.[comp];
      if (fee && Number(fee.valorPago || 0) < Number(fee.valorTotal || 100)) {
        const diaVenc = Number(fee.vencimentoDia || 10);
        const diffDias = diaVenc - hoje.getDate();
        if (diffDias <= Number(regraMens.antecedenciaDias ?? 3)) {
          this.adicionarNotificacaoApp({
            categoria: 'mensalidade',
            titulo: diffDias < 0 ? 'Mensalidade em Atraso' : 'Lembrete: Mensalidade Próxima do Vencimento',
            mensagem: `Competência ${comp} com saldo em aberto (vencimento dia ${diaVenc}). Clique para anexar comprovante Pix.`,
            rotaDestino: 'fee-details'
          });
          gerados += 1;
        }
      }
    }

    // 2. Regra de Próxima Gira no Calendário
    const regraGira = regras.find((r) => r.chave === 'gira_escala_proxima');
    if (regraGira?.ativo) {
      const ant = Number(regraGira.antecedenciaDias ?? 1);
      const proxEvento = (this.state.eventos || []).find((ev) => {
        if (!ev.data) return false;
        const dtEv = new Date(`${ev.data}T12:00:00`);
        const diff = Math.round((dtEv - hoje) / 86400000);
        return diff >= 0 && diff <= ant;
      });
      if (proxEvento) {
        this.adicionarNotificacaoApp({
          categoria: 'gira',
          titulo: `Lembrete de Gira: ${proxEvento.titulo}`,
          mensagem: `Gira programada para ${proxEvento.data} às ${proxEvento.horario || '19:30'}. Confira a escala da casa.`,
          rotaDestino: 'calendar'
        });
        gerados += 1;
      }
    }

    return gerados;
  },

  registrarPresencaGira({ dataGira, tituloGira, mediumId, status = 'presente', justificativa = '' }) {
    if (!mediumId || !dataGira) return null;
    const titulo = (tituloGira || 'Gira da Casa').trim();
    const list = this.state.presencaGiras;
    const existing = list.find(
      (p) => p.dataGira === dataGira && p.tituloGira === titulo && p.mediumId === mediumId
    );
    if (existing) {
      existing.status = status;
      existing.justificativa = (justificativa || '').trim();
      this.save();
      return existing;
    }
    const item = {
      id: `pres-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      dataGira,
      tituloGira: titulo,
      mediumId,
      status,
      justificativa: (justificativa || '').trim()
    };
    list.unshift(item);
    this.save();
    return item;
  },

  adicionarBanhoErvas({ nome, finalidade = 'equilibrio', orixasLinhas = '', ervas, preparo, restricoes = '', visibilidade = 'mediuns' }) {
    if (!(nome || '').trim() || !(ervas || '').trim() || !(preparo || '').trim()) return null;
    const item = {
      id: `banho-${Date.now()}-${Math.floor(Math.random() * 100)}`,
      nome: nome.trim(),
      finalidade,
      orixasLinhas: orixasLinhas.trim(),
      ervas: ervas.trim(),
      preparo: preparo.trim(),
      restricoes: restricoes.trim(),
      visibilidade
    };
    this.state.banhoErvas.unshift(item);
    this.save();
    return item;
  },

  removerBanhoErvas(id) {
    this.state.banhoErvas = this.state.banhoErvas.filter((b) => b.id !== id);
    this.save();
  },

  getFilaGiraSessoes() {
    const sessions = this.state.filaGira?.sessoes || [];
    const active = this.state.filaGira?.sessaoAtiva;
    return active && !sessions.some((session) => session.id === active.id)
      ? [...sessions, active]
      : sessions;
  },

  isFilaGiraSessionOpen(session, now = new Date()) {
    if (!session || session.status !== 'aberta' || !session.data) return false;
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (session.data !== today) return false;
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const opening = String(session.horaAbertura || '').slice(0, 5);
    const closing = String(session.horaFechamento || '').slice(0, 5);
    if (opening) {
      const [hours, minutes] = opening.split(':').map(Number);
      if (currentMinutes < hours * 60 + minutes) return false;
    }
    if (closing) {
      const [hours, minutes] = closing.split(':').map(Number);
      if (currentMinutes >= hours * 60 + minutes) return false;
    }
    return true;
  },

  abrirSessaoFilaGira({
    id,
    eventoId = '',
    titulo,
    data,
    horaAbertura = '',
    horaFechamento = '',
    cambonoId = '',
    limiteOnline = '19:30',
    limitePresencial = '20:00'
  }) {
    const session = {
      id: id || `sess-${Date.now()}`,
      eventoId,
      titulo: (titulo || 'Gira da Casa').trim(),
      data: data || new Date().toISOString().slice(0, 10),
      status: 'aberta',
      horaAbertura,
      horaFechamento,
      cambonoId,
      limiteOnline,
      limitePresencial
    };
    if (!Array.isArray(this.state.filaGira.sessoes)) this.state.filaGira.sessoes = [];
    const existingIndex = this.state.filaGira.sessoes.findIndex((item) => item.id === session.id);
    if (existingIndex >= 0) this.state.filaGira.sessoes[existingIndex] = session;
    else this.state.filaGira.sessoes.push(session);
    this.state.filaGira.sessaoAtiva = session;
    this.save();
    return session;
  },

  encerrarSessaoFilaGira(sessionId = this.state.filaGira?.sessaoAtiva?.id) {
    const session = this.getFilaGiraSessoes().find((item) => item.id === sessionId);
    if (session) {
      session.status = 'encerrada';
      if (this.state.filaGira.sessaoAtiva?.id === sessionId) {
        this.state.filaGira.sessaoAtiva.status = 'encerrada';
      }
      this.save();
    }
  },

  adicionarEntidadeFilaGira({ sessaoId = this.state.filaGira?.sessaoAtiva?.id, nome, linha = '', mediumResponsavel = '' }) {
    const clean = (nome || '').trim();
    if (!clean || !sessaoId) return null;
    const ent = {
      id: `ent-${Date.now()}-${Math.floor(Math.random() * 100)}`,
      sessaoId,
      nome: clean,
      linha: (linha || '').trim(),
      mediumResponsavel: (mediumResponsavel || '').trim(),
      ativa: true
    };
    this.state.filaGira.entidades.push(ent);
    this.save();
    return ent;
  },

  entrarNaFilaGira({ sessaoId = this.state.filaGira?.sessaoAtiva?.id, consulenteNome, canal = 'online', observacao = '', entidadeId = null }) {
    const clean = (consulenteNome || '').trim();
    if (!clean || !sessaoId) return null;
    const sessao = this.getFilaGiraSessoes().find((item) => item.id === sessaoId);
    if (!this.isFilaGiraSessionOpen(sessao)) return null;

    const list = this.state.filaGira.atendimentos.filter((entry) => entry.sessaoId === sessaoId);
    const nextOrder = list.length > 0 ? Math.max(...list.map((a) => Number(a.ordem || 0))) + 1 : 1;
    const now = new Date();
    const hora = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const item = {
      id: `at-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      sessaoId,
      consulenteNome: clean,
      canal,
      entidadeId: entidadeId || null,
      status: 'aguardando',
      observacao: (observacao || '').trim(),
      ordem: nextOrder,
      criadoEm: hora
    };
    this.state.filaGira.atendimentos.push(item);
    this.save();
    return item;
  },

  atualizarAtendimentoFilaGira(atendimentoId, patch = {}) {
    const item = this.state.filaGira?.atendimentos.find((a) => a.id === atendimentoId);
    if (!item) return false;
    Object.assign(item, patch);
    this.save();
    return true;
  },

  reconciliarExtratoItem({ txHash, acao, competencia, mediumId, valor, data, categoria, descricao }) {
    if (!txHash) return { ok: false, error: 'Hash da transação ausente.' };
    if (!Array.isArray(this.state.conciliacaoHashes)) {
      this.state.conciliacaoHashes = [];
    }
    if (this.state.conciliacaoHashes.includes(txHash)) {
      return { ok: false, error: 'Transação já conciliada anteriormente (duplicidade evitada).' };
    }

    if (acao === 'mensalidade') {
      const med = this.state.mediums.find((m) => m.id === mediumId);
      const comp = competencia || (data ? data.slice(0, 7) : '2026-12');
      const amt = Number(valor || 0);
      if (!med || amt <= 0) return { ok: false, error: 'Selecione um médium e valor válido.' };

      if (!this.state.mensalidades[comp]) {
        this.state.mensalidades[comp] = {
          competencia: comp,
          vencimentoDia: med.vencimentoDia || 10,
          valorTotal: med.valorPadrao || 100,
          valorPago: 0,
          status: 'pendente',
          observacoes: `Lançado via conciliação bancária (${comp})`,
          pagamentos: []
        };
      }
      const fee = this.state.mensalidades[comp];
      fee.valorPago = Math.min(Number(fee.valorTotal || 100), Number(fee.valorPago || 0) + amt);
      fee.status = fee.valorPago >= fee.valorTotal ? 'pago' : 'parcial';
      fee.pagamentos.unshift({
        id: `pay-ofx-${Date.now()}`,
        data: data || new Date().toISOString().slice(0, 10),
        valor: amt,
        descricao: `${med.nome} — ${descricao || 'Conciliação OFX/CSV'}`,
        forma: 'pix',
        status_validacao: 'validado'
      });
      this.recomputeAdminStats();
    } else if (acao === 'fluxo_caixa') {
      const amt = Math.abs(Number(valor || 0));
      if (amt <= 0) return { ok: false, error: 'Valor inválido para Fluxo de Caixa.' };
      const isFundoTerreno = (categoria || '').toLowerCase().includes('terreno');
      this.state.fluxoCaixa.unshift({
        id: `cx-ofx-${Date.now()}-${Math.floor(Math.random() * 100)}`,
        tipo: Number(valor) >= 0 ? 'entrada' : 'saida',
        categoria: categoria || (Number(valor) >= 0 ? 'Doações e Eventos' : 'Manutenção e Materiais'),
        descricao: descricao || 'Lançamento via extrato bancário',
        valor: amt,
        data: data || new Date().toISOString().slice(0, 10),
        fundoTerreno: isFundoTerreno
      });
    }

    this.state.conciliacaoHashes.push(txHash);
    this.save();
    return { ok: true };
  },


  recomputeAdminStats() {
    const ativos = this.state.mediums.filter(
      (m) => m.status === 'ativo' && m.role !== 'consulente'
    ).length;
    this.state.adminStats.mediunsAtivos = ativos;

    const comp = this.state.selectedCompetencia || '2026-11';
    const adminRows = (this.state.adminMensalidadesList || []).filter(
      (m) => m.competencia === comp
    );
    const feesList =
      adminRows.length > 0
        ? adminRows.map((m) => ({
            valorTotal: Number(m.valor_total || 0),
            valorPago: Number(m.valor_pago || 0),
            pagamentos: m.pagamentos_mensalidade || []
          }))
        : Object.values(this.state.mensalidades || {}).filter((f) => f.competencia === comp);

    if (feesList.length > 0) {
      let pagas = 0;
      let pendentes = 0;
      let recebidoComp = 0;

      feesList.forEach((f) => {
        const pagoValidado = (f.pagamentos || [])
          .filter((p) => (p.status_validacao || 'validado') === 'validado')
          .reduce((acc, p) => acc + Number(p.valor || 0), 0);
        const efetivoPago = Math.max(Number(f.valorPago || 0), pagoValidado);
        recebidoComp += efetivoPago;

        const valorTotal = Number(f.valorTotal || 0);
        if (efetivoPago >= valorTotal && valorTotal > 0) {
          pagas += 1;
        } else {
          pendentes += 1;
        }
      });

      this.state.adminStats.mensalidadesPagas = pagas;
      this.state.adminStats.mensalidadesPendentes = pendentes;
      this.state.adminStats.totalRecebidoMes = recebidoComp;
    }
  },

  loginAs(perfil, nomeCustom, extra = {}) {
    const isAdmin = perfil === 'admin';
    const isInactiveDemo = extra.status === 'inativo';
    this.state.user = isAdmin
      ? {
          uid: 'demo-admin',
          nome: nomeCustom || 'Pai Felipe (Administração)',
          email: 'admin@tupta.org.br',
          perfil: 'admin',
          role: 'admin',
          status: 'ativo',
          funcaoCasa: 'Dirigente / Tesouraria',
          diario_espiritual: 'Registro administrativo e espiritual da direção.',
          orixas_guias: { frente: 'Oxalá', junto: 'Ogum', guiaChefe: 'Pai Tomé das Almas' },
          ...extra
        }
      : {
          uid: extra.uid || 'demo-medium',
          nome: nomeCustom || 'Médium',
          email: extra.email || 'medium@tupta.org.br',
          perfil: 'medium',
          role: extra.role || 'medium',
          status: isInactiveDemo ? 'inativo' : 'ativo',
          funcaoCasa: extra.funcaoCasa || 'Médium de Corrente',
          diario_espiritual:
            extra.diario_espiritual ||
            'Desenvolvimento com Caboclo e Preto Velho. Firmeza de cabeça semanal.',
          orixas_guias: extra.orixas_guias || {
            frente: 'Oxóssi',
            junto: 'Oxum',
            guiaChefe: 'Pai Tomé das Almas'
          },
          ...extra
        };
    this.save();
  },

  setUserFromProfile(profile) {
    if (!profile) {
      this.state.user = null;
      this.save();
      return;
    }
    this.state.user = {
      uid: profile.id,
      nome: profile.nome,
      email: profile.email || '',
      perfil: profile.role === 'admin' ? 'admin' : 'medium',
      role: profile.role || 'consulente',
      status: profile.status || 'ativo',
      funcaoCasa: profile.funcao_casa || 'Médium em Desenvolvimento',
      telefone: profile.telefone || '',
      data_nascimento: profile.data_nascimento || '',
      endereco: profile.endereco || '',
      cep: profile.cep || '',
      sexo: profile.sexo || '',
      orixas_guias: profile.orixas_guias || {},
      diario_espiritual: profile.diario_espiritual || '',
      valor_mensalidade: Number(profile.valor_mensalidade ?? 100),
      vencimento_dia: Number(profile.vencimento_dia ?? 10)
    };
    this.save();
  },

  logout() {
    this.state.user = null;
    this.save();
  },

  async loadSessionFromSupabase() {
    if (!isSupabaseConfigured()) return { status: 'demo' };

    const supabase = await initializeSupabase();
    if (!supabase) return { status: 'demo' };

    const { data, error } = await supabase.auth.getSession();
    if (error || !data?.session?.user) {
      // Se já existe usuário autenticado localmente e o getSession apenas oscilou, mantém até SIGNED_OUT explícito
      if (this.state.user && !error) {
        this.logout();
      }
      return { status: 'unauthenticated' };
    }

    const authUser = data.session.user;
    const { data: profile, error: profError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (profError || !profile) {
      // Fallback seguro: se o usuário já existe no Auth com UUID válido, monta perfil mínimo em vez de derrubar para visitante
      const fallbackProfile = {
        id: authUser.id,
        nome: authUser.user_metadata?.nome || authUser.email?.split('@')[0] || 'Médium',
        email: authUser.email || '',
        role: 'medium',
        status: 'ativo',
        funcao_casa: 'Médium em Desenvolvimento',
        valor_mensalidade: 100,
        vencimento_dia: 10
      };
      this.setUserFromProfile(fallbackProfile);
      return { status: 'authenticated', profile: fallbackProfile };
    }

    if (profile.status === 'inativo') {
      await supabase.auth.signOut().catch(() => null);
      this.logout();
      return {
        status: 'inactive',
        message: 'Seu acesso está temporariamente inativo. Procure a direção do TUPTA.'
      };
    }

    this.setUserFromProfile(profile);
    return { status: 'authenticated', profile };
  },

  async signOutSupabase() {
    if (isSupabaseConfigured()) {
      const supabase = await initializeSupabase();
      if (!supabase) {
        this.logout();
        return;
      }
      await supabase.auth.signOut().catch(() => null);
    }
    this.logout();
  },

  isActiveUser() {
    const u = this.state.user;
    return Boolean(u && u.status === 'ativo');
  },

  canReadApostila() {
    const u = this.state.user;
    return Boolean(u && u.status === 'ativo' && (u.role === 'medium' || u.role === 'admin'));
  },

  hasSignedTerm(tipoTermo) {
    const uid = this.state.user?.uid;
    if (!uid) return false;
    return this.state.termosAssinados.some(
      (t) => t.profile_id === uid && t.tipo_termo === tipoTermo && t.aceito
    );
  },

  hasApostilaAccess(apostilaId, mediumId = this.state.user?.uid) {
    if (!mediumId) return false;
    if (mediumId === this.state.user?.uid && this.state.user?.perfil === 'admin') return true;
    const med = this.state.mediums.find((m) => m.id === mediumId);
    if (med?.role === 'admin') return true;
    return (this.state.apostilasLiberacoes || []).some(
      (l) => l.apostila_id === apostilaId && l.medium_id === mediumId
    );
  },

  getUnreadDirectionRepliesCount() {
    const u = this.state.user;
    if (!u) return 0;
    if (u.perfil === 'admin') {
      return (this.state.mensagensDirecao || []).filter((m) => !m.resposta_direcao).length;
    }
    return (this.state.mensagensDirecao || []).filter(
      (m) => m.remetente_id === u.uid && Boolean(m.resposta_direcao)
    ).length;
  },

  getFundoTerrenoTotal() {
    return (this.state.fluxoCaixa || [])
      .filter((item) => item.tipo === 'entrada' && item.fundo_terreno)
      .reduce((acc, item) => acc + Number(item.valor || 0), 0);
  },

  getAuthorizedApostilasPdf() {
    const u = this.state.user;
    if (!u || u.status !== 'ativo') return [];
    const list = (this.state.apostilasPdf || [])
      .filter((a) => a.ativo !== false)
      .sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
    if (u.perfil === 'admin') return list;
    return list.filter((a) => this.hasApostilaAccess(a.id, u.uid));
  },

  registerFeePayment(
    competencia,
    valor,
    forma = 'Pix',
    observacao = '',
    { comprovanteUrl = '', comprovanteNome = '', statusValidacao = 'validado' } = {}
  ) {
    const num = Number(valor);
    if (!num || num <= 0) return false;

    if (!this.state.mensalidades[competencia]) {
      this.state.mensalidades[competencia] = {
        competencia,
        vencimentoDia: this.state.user?.vencimento_dia || 10,
        valorTotal: this.state.user?.valor_mensalidade || 100,
        valorPago: 0,
        status: 'pendente',
        observacoes: 'Mensalidade aberta para esta competência.',
        pagamentos: []
      };
    }

    const fee = this.state.mensalidades[competencia];
    const restanteAtual = Math.max(0, fee.valorTotal - fee.valorPago);
    const aplicado = Math.min(num, restanteAtual);
    if (aplicado <= 0) return false;

    const hoje = new Date().toISOString().slice(0, 10);
    const isAdmin = this.state.user?.perfil === 'admin';
    const validacaoFinal = isAdmin ? 'validado' : statusValidacao;

    if (validacaoFinal === 'validado') {
      fee.valorPago += aplicado;
    }

    const novoRestante = Math.max(0, fee.valorTotal - fee.valorPago);
    fee.status = novoRestante === 0 ? 'pago' : fee.valorPago > 0 ? 'parcial' : 'pendente';

    fee.pagamentos.unshift({
      id: `pag-${Date.now()}`,
      data: hoje,
      valor: aplicado,
      descricao:
        validacaoFinal === 'pendente'
          ? 'Comprovante enviado (aguardando validação)'
          : novoRestante === 0
          ? 'Quitação'
          : 'Pagamento parcial',
      forma,
      comprovante_url: comprovanteUrl,
      comprovante_nome: comprovanteNome,
      status_validacao: validacaoFinal
    });

    if (observacao.trim()) {
      fee.observacoes = observacao.trim();
    } else if (validacaoFinal === 'pendente') {
      fee.observacoes = 'Comprovante Pix anexado e enviado para conferência da Direção.';
    } else if (novoRestante === 0) {
      fee.observacoes = 'Mensalidade quitada integralmente. Axé!';
    } else {
      fee.observacoes = `Pagamento parcial de R$ ${aplicado.toFixed(2).replace('.', ',')} registrado. Restam R$ ${novoRestante.toFixed(2).replace('.', ',')} para quitação!`;
    }

    if (validacaoFinal === 'validado') {
      this.state.adminStats.totalRecebidoMes += aplicado;
      if (novoRestante === 0 && this.state.adminStats.mensalidadesPendentes > 0) {
        this.state.adminStats.mensalidadesPagas += 1;
        this.state.adminStats.mensalidadesPendentes -= 1;
      }
    }

    this.save();
    return true;
  }
};
