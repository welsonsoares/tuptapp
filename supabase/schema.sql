-- ============================================================================
-- TUPTAPP — Tenda de Umbanda Pai Tomé das Almas
-- Script completo para execução no SQL Editor do Supabase
-- Inclui: Tabelas, Índices, Funções auxiliares, Triggers, RLS e Storage Buckets
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. TABELAS PRINCIPAIS
-- ============================================================================

-- 1.1 Perfis de usuários (vinculado a auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nome text NOT NULL,
  email text,
  telefone text,
  data_nascimento date,
  endereco text,
  cep text,
  sexo text,
  role text NOT NULL DEFAULT 'consulente'
    CHECK (role IN ('consulente', 'pre_medium', 'medium', 'admin')),
  status text NOT NULL DEFAULT 'ativo'
    CHECK (status IN ('ativo', 'inativo')),
  funcao_casa text DEFAULT 'Médium em Desenvolvimento',
  orixas_guias jsonb NOT NULL DEFAULT '{}'::jsonb,
  diario_espiritual text NOT NULL DEFAULT '',
  valor_mensalidade numeric(10, 2) NOT NULL DEFAULT 100.00 CHECK (valor_mensalidade >= 0),
  vencimento_dia integer NOT NULL DEFAULT 10 CHECK (vencimento_dia BETWEEN 1 AND 31),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS endereco text,
  ADD COLUMN IF NOT EXISTS cep text;

-- 1.2 Pré-cadastros públicos ("Quero entrar para a casa")
CREATE TABLE IF NOT EXISTS public.pre_cadastros_consulentes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  telefone text NOT NULL,
  email text,
  mensagem text,
  status text NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente', 'em_barco', 'arquivado')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.3 Barcos de Búzios
CREATE TABLE IF NOT EXISTS public.barcos_buzios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome_barco text NOT NULL,
  data_jogo date,
  valor numeric(10, 2) NOT NULL DEFAULT 0 CHECK (valor >= 0),
  lista_materiais text DEFAULT '',
  status text NOT NULL DEFAULT 'aberto'
    CHECK (status IN ('aberto', 'concluido')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.4 Participantes dos Barcos de Búzios
CREATE TABLE IF NOT EXISTS public.barco_participantes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barco_id uuid NOT NULL REFERENCES public.barcos_buzios(id) ON DELETE CASCADE,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  pre_cadastro_id uuid REFERENCES public.pre_cadastros_consulentes(id) ON DELETE SET NULL,
  nome text NOT NULL,
  valor_pago numeric(10, 2) NOT NULL DEFAULT 0 CHECK (valor_pago >= 0),
  confirmado boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.5 Obrigações Espirituais (histórico preservado mesmo se médium inativar)
CREATE TABLE IF NOT EXISTS public.obrigacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  medium_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  tipo text NOT NULL
    CHECK (tipo IN ('buzios', 'anjo_guarda', 'batismo', 'coroacao', 'outro')),
  data_realizacao date NOT NULL,
  observacoes text DEFAULT '',
  registrado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.6 Mensalidades por competência (YYYY-MM)
CREATE TABLE IF NOT EXISTS public.mensalidades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  medium_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  competencia text NOT NULL CHECK (competencia ~ '^\d{4}-\d{2}$'),
  vencimento_dia integer NOT NULL DEFAULT 10 CHECK (vencimento_dia BETWEEN 1 AND 31),
  valor_total numeric(10, 2) NOT NULL DEFAULT 100.00 CHECK (valor_total >= 0),
  valor_pago numeric(10, 2) NOT NULL DEFAULT 0.00 CHECK (valor_pago >= 0),
  status text NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente', 'parcial', 'pago', 'atrasado')),
  observacoes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (medium_id, competencia)
);

-- 1.7 Pagamentos de Mensalidade (suporte a pagamento integral, parcial e comprovante Pix)
CREATE TABLE IF NOT EXISTS public.pagamentos_mensalidade (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mensalidade_id uuid NOT NULL REFERENCES public.mensalidades(id) ON DELETE CASCADE,
  medium_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  valor numeric(10, 2) NOT NULL CHECK (valor > 0),
  forma_pagamento text NOT NULL DEFAULT 'Pix',
  data_pagamento date NOT NULL DEFAULT CURRENT_DATE,
  observacoes text DEFAULT '',
  comprovante_url text,
  status_validacao text NOT NULL DEFAULT 'pendente'
    CHECK (status_validacao IN ('pendente', 'validado', 'rejeitado')),
  validado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  validado_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.8 Termos de Aceite & Assinaturas Digitais
CREATE TABLE IF NOT EXISTS public.termos_assinados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  tipo_termo text NOT NULL
    CHECK (tipo_termo IN ('lgpd_sigilo', 'barco_buzios', 'mensalidade')),
  aceito boolean NOT NULL DEFAULT true,
  assinatura_url text NOT NULL,
  user_agent text,
  assinado_em timestamptz NOT NULL DEFAULT now()
);

-- 1.9 Apostila Digital Protegida
CREATE TABLE IF NOT EXISTS public.apostila_conteudos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  categoria text NOT NULL
    CHECK (categoria IN ('fundamentos', 'pontos', 'ervas_banhos', 'orixas')),
  titulo text NOT NULL,
  conteudo text NOT NULL,
  ordem integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.10 Eventos do Calendário
CREATE TABLE IF NOT EXISTS public.eventos_calendario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  data date NOT NULL,
  titulo text NOT NULL,
  horario text DEFAULT '',
  tipo text NOT NULL DEFAULT 'gira'
    CHECK (tipo IN ('gira', 'reuniao', 'evento')),
  descricao text DEFAULT '',
  imagem_path text,
  imagem_proporcao text NOT NULL DEFAULT '16:9'
    CHECK (imagem_proporcao IN ('16:9', '1:1')),
  visibilidade text NOT NULL DEFAULT 'publico'
    CHECK (visibilidade IN ('publico', 'mediuns')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.eventos_calendario
  ADD COLUMN IF NOT EXISTS imagem_path text,
  ADD COLUMN IF NOT EXISTS imagem_proporcao text NOT NULL DEFAULT '16:9';

-- Datas importantes do calendário da Umbanda de 2027 (seguro para executar novamente)
INSERT INTO public.eventos_calendario (data, titulo, horario, tipo, descricao, visibilidade)
SELECT important_date.data,
       important_date.titulo,
       '',
       'evento',
       important_date.descricao,
       'publico'
FROM (
  VALUES
    ('2027-01-01'::date, 'Ano-Novo — Homenagem a Oxalá', 'Homenagem a Oxalá.'),
    ('2027-01-06'::date, 'Dia de Reis', 'Data ligada a Oxalá.'),
    ('2027-01-14'::date, 'Lavagem do Bonfim', 'Senhor do Bonfim e Oxalá.'),
    ('2027-01-20'::date, 'Dia de Oxóssi', 'Sincretismo com São Sebastião.'),
    ('2027-01-21'::date, 'Combate à Intolerância Religiosa', ''),
    ('2027-02-02'::date, 'Dia de Iemanjá', 'Nossa Senhora dos Navegantes.'),
    ('2027-02-10'::date, 'Início da Quaresma', 'Período de recolhimento em alguns terreiros.'),
    ('2027-03-19'::date, 'Xangô Agodô', 'Sincretismo com São José.'),
    ('2027-03-26'::date, 'Sexta-feira Santa', 'Dia de reflexão.'),
    ('2027-03-27'::date, 'Sábado de Aleluia', 'Encerramento do recolhimento.'),
    ('2027-03-28'::date, 'Páscoa', 'Renovação espiritual.'),
    ('2027-04-19'::date, 'Dia de Logunedé', 'São Expedito em algumas tradições.'),
    ('2027-04-23'::date, 'Dia de Ogum', 'Sincretismo com São Jorge.'),
    ('2027-05-13'::date, 'Dia dos Pretos-Velhos', 'Memória da Abolição.'),
    ('2027-05-24'::date, 'Dia do Povo Cigano', 'Homenagens a Santa Sara Kali.'),
    ('2027-05-27'::date, 'Homenagens a Oxóssi', 'Corpus Christi.'),
    ('2027-05-30'::date, 'Dia de Obá', 'Sincretismo com Santa Joana d''Arc.'),
    ('2027-06-13'::date, 'Homenagens a Exu', 'Santo Antônio.'),
    ('2027-06-13'::date, 'Ogum — tradição baiana', 'Santo Antônio.'),
    ('2027-06-24'::date, 'Dia de Xangô', 'São João Batista.'),
    ('2027-06-29'::date, 'Homenagens a Xangô', 'São Pedro.'),
    ('2027-07-02'::date, 'Dia dos Caboclos', 'Independência da Bahia.'),
    ('2027-07-02'::date, 'Homenagens aos Boiadeiros', ''),
    ('2027-07-07'::date, 'Dia de Zé Pelintra', 'Linha dos Malandros.'),
    ('2027-07-14'::date, 'Dia de Oxum', 'Nossa Senhora do Carmo.'),
    ('2027-07-22'::date, 'Homenagens às Pombagiras', 'Maria Padilha.'),
    ('2027-07-26'::date, 'Dia de Nanã', 'Sant''Ana.'),
    ('2027-08-15'::date, 'Homenagens a Iemanjá', 'Nossa Senhora da Assunção.'),
    ('2027-08-16'::date, 'Dia de Obaluaiê e Omolu', 'São Roque.'),
    ('2027-08-24'::date, 'Dia de Oxumarê', 'São Bartolomeu.'),
    ('2027-09-27'::date, 'Dia dos Erês', 'Ibejis — São Cosme e São Damião.'),
    ('2027-09-29'::date, 'Dia de São Miguel Arcanjo', 'Devoção em algumas casas.'),
    ('2027-09-30'::date, 'Dia de Xangô', 'São Jerônimo.'),
    ('2027-10-05'::date, 'Dia de Ossaim', 'Orixá das ervas e folhas.'),
    ('2027-10-07'::date, 'Homenagens aos Pretos-Velhos', 'Nossa Senhora do Rosário.'),
    ('2027-10-12'::date, 'Dia de Oxum', 'Nossa Senhora Aparecida.'),
    ('2027-10-28'::date, 'Homenagens a Zé Pelintra', 'Linha dos Malandros.'),
    ('2027-11-02'::date, 'Dia das Almas', 'Finados — Pretos-Velhos e Omolu.'),
    ('2027-11-15'::date, 'Dia Nacional da Umbanda', 'Celebração da religião.'),
    ('2027-11-20'::date, 'Dia da Consciência Negra', 'Ancestralidade e resistência.'),
    ('2027-11-25'::date, 'Dia dos Baianos e Baianas', 'Tradição de algumas casas.'),
    ('2027-12-04'::date, 'Dia de Iansã', 'Santa Bárbara.'),
    ('2027-12-08'::date, 'Dia de Oxum e Iemanjá', 'Nossa Senhora da Conceição.'),
    ('2027-12-13'::date, 'Dia de Exu', 'Santa Luzia.'),
    ('2027-12-15'::date, 'Homenagens aos Marinheiros', ''),
    ('2027-12-17'::date, 'Dia de Omolu', 'São Lázaro.'),
    ('2027-12-25'::date, 'Dia de Oxalá', 'Natal.'),
    ('2027-12-31'::date, 'Homenagens a Iemanjá', 'Réveillon.')
) AS important_date(data, titulo, descricao)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.eventos_calendario AS existing_event
  WHERE existing_event.data = important_date.data
    AND existing_event.titulo IN (
      important_date.titulo,
      'Data importante — ' || important_date.titulo
    )
);

UPDATE public.eventos_calendario
SET titulo = regexp_replace(titulo, '^Data importante[[:space:]]*[—–-][[:space:]]*', '')
WHERE data >= DATE '2027-01-01'
  AND data < DATE '2028-01-01'
  AND titulo ~ '^Data importante[[:space:]]*[—–-][[:space:]]*';

-- 1.11 Comunicados da Casa
CREATE TABLE IF NOT EXISTS public.comunicados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL,
  resumo text NOT NULL,
  conteudo text DEFAULT '',
  data_publicacao date NOT NULL DEFAULT CURRENT_DATE,
  imagem_url text DEFAULT './assets/gira-cafe.svg',
  visibilidade text NOT NULL DEFAULT 'mediuns'
    CHECK (visibilidade IN ('publico', 'mediuns')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.12 Mensagens Privadas à Direção & Feedback do App
CREATE TABLE IF NOT EXISTS public.mensagens_direcao (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  remetente_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  tipo text NOT NULL CHECK (tipo IN ('duvida_pai', 'feedback_app')),
  assunto text NOT NULL,
  mensagem text NOT NULL,
  resposta_direcao text,
  respondido_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Índices úteis para performance
CREATE INDEX IF NOT EXISTS idx_profiles_role_status ON public.profiles(role, status);
CREATE INDEX IF NOT EXISTS idx_obrigacoes_medium ON public.obrigacoes(medium_id, data_realizacao DESC);
CREATE INDEX IF NOT EXISTS idx_mensalidades_medium_comp ON public.mensalidades(medium_id, competencia);
CREATE INDEX IF NOT EXISTS idx_pagamentos_mensalidade ON public.pagamentos_mensalidade(mensalidade_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_termos_profile ON public.termos_assinados(profile_id, tipo_termo);
CREATE INDEX IF NOT EXISTS idx_apostila_cat_ordem ON public.apostila_conteudos(categoria, ordem);
CREATE INDEX IF NOT EXISTS idx_eventos_data_vis ON public.eventos_calendario(data, visibilidade);
CREATE INDEX IF NOT EXISTS idx_comunicados_data_vis ON public.comunicados(data_publicacao DESC, visibilidade);
CREATE INDEX IF NOT EXISTS idx_mensagens_remetente ON public.mensagens_direcao(remetente_id, created_at DESC);

-- ============================================================================
-- 2. FUNÇÕES AUXILIARES DE SEGURANÇA E TRIGGERS
-- ============================================================================

-- Verifica se usuário autenticado é admin ativo (Pai Felipe / Júlia)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND status = 'ativo'
  );
$$;

-- Verifica se usuário autenticado é integrante ativo da corrente (pré-médium, médium ou admin)
CREATE OR REPLACE FUNCTION public.is_active_member()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND status = 'ativo'
      AND role IN ('pre_medium', 'medium', 'admin')
  );
$$;

-- Verifica se usuário autenticado é médium ativo ou admin (acesso à apostila digital)
CREATE OR REPLACE FUNCTION public.is_active_medium_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND status = 'ativo'
      AND role IN ('medium', 'admin')
  );
$$;

-- Cria perfil automaticamente ao cadastrar usuário no Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
BEGIN
  v_role := COALESCE(NEW.raw_user_meta_data ->> 'role', 'consulente');
  IF v_role NOT IN ('consulente', 'pre_medium', 'medium', 'admin') THEN
    v_role := 'consulente';
  END IF;

  INSERT INTO public.profiles (id, nome, email, telefone, role, status, funcao_casa)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'nome', split_part(COALESCE(NEW.email, 'Novo Integrante'), '@', 1)),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'telefone', ''),
    v_role,
    'ativo',
    COALESCE(
      NEW.raw_user_meta_data ->> 'funcao_casa',
      CASE WHEN v_role = 'medium' THEN 'Médium de Corrente'
           WHEN v_role = 'pre_medium' THEN 'Pré-Médium'
           ELSE 'Médium em Desenvolvimento' END
    )
  )
  ON CONFLICT (id) DO UPDATE
  SET
    nome = EXCLUDED.nome,
    telefone = COALESCE(NULLIF(EXCLUDED.telefone, ''), public.profiles.telefone),
    role = EXCLUDED.role,
    funcao_casa = COALESCE(NULLIF(EXCLUDED.funcao_casa, ''), public.profiles.funcao_casa);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Impede que usuários não-admin alterem campos protegidos do próprio perfil
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.status IS DISTINCT FROM OLD.status
       OR NEW.valor_mensalidade IS DISTINCT FROM OLD.valor_mensalidade
       OR NEW.vencimento_dia IS DISTINCT FROM OLD.vencimento_dia
       OR NEW.funcao_casa IS DISTINCT FROM OLD.funcao_casa
       OR (NEW.orixas_guias -> 'banda_mediunica') IS DISTINCT FROM (OLD.orixas_guias -> 'banda_mediunica') THEN
      RAISE EXCEPTION 'Somente a administração pode alterar role, status, função, parâmetros financeiros ou a Ficha da Banda Mediúnica.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_privilege_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_privilege_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- Recalcula automaticamente o valor pago e status da mensalidade quando um pagamento é validado
CREATE OR REPLACE FUNCTION public.sync_mensalidade_totals()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mensalidade_id uuid;
  v_total_pago numeric(10, 2);
  v_valor_total numeric(10, 2);
  v_novo_status text;
BEGIN
  v_mensalidade_id := COALESCE(NEW.mensalidade_id, OLD.mensalidade_id);

  SELECT COALESCE(SUM(valor), 0)
    INTO v_total_pago
    FROM public.pagamentos_mensalidade
   WHERE mensalidade_id = v_mensalidade_id
     AND status_validacao = 'validado';

  SELECT valor_total
    INTO v_valor_total
    FROM public.mensalidades
   WHERE id = v_mensalidade_id;

  IF v_valor_total IS NOT NULL THEN
    IF v_total_pago >= v_valor_total AND v_valor_total > 0 THEN
      v_novo_status := 'pago';
    ELSIF v_total_pago > 0 THEN
      v_novo_status := 'parcial';
    ELSE
      v_novo_status := 'pendente';
    END IF;

    UPDATE public.mensalidades
       SET valor_pago = v_total_pago,
           status = v_novo_status
     WHERE id = v_mensalidade_id;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_mensalidade_totals ON public.pagamentos_mensalidade;
CREATE TRIGGER trg_sync_mensalidade_totals
  AFTER INSERT OR UPDATE OR DELETE ON public.pagamentos_mensalidade
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_mensalidade_totals();

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pre_cadastros_consulentes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barcos_buzios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barco_participantes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.obrigacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mensalidades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pagamentos_mensalidade ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.termos_assinados ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apostila_conteudos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.eventos_calendario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comunicados ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mensagens_direcao ENABLE ROW LEVEL SECURITY;

-- PROFILES (NUNCA EXCLUIR MÉDIUNS!)
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles_update_own_active_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_active_or_admin"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING ((auth.uid() = id AND status = 'ativo') OR public.is_admin())
  WITH CHECK ((auth.uid() = id AND status = 'ativo') OR public.is_admin());

DROP POLICY IF EXISTS "profiles_never_delete" ON public.profiles;
CREATE POLICY "profiles_never_delete"
  ON public.profiles FOR DELETE
  TO authenticated
  USING (false);

-- PRE_CADASTROS_CONSULENTES (público envia; apenas admin lê e atualiza)
DROP POLICY IF EXISTS "pre_cadastros_insert_public" ON public.pre_cadastros_consulentes;
CREATE POLICY "pre_cadastros_insert_public"
  ON public.pre_cadastros_consulentes FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "pre_cadastros_admin_select" ON public.pre_cadastros_consulentes;
CREATE POLICY "pre_cadastros_admin_select"
  ON public.pre_cadastros_consulentes FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "pre_cadastros_admin_update" ON public.pre_cadastros_consulentes;
CREATE POLICY "pre_cadastros_admin_update"
  ON public.pre_cadastros_consulentes FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- BARCOS_BUZIOS & BARCO_PARTICIPANTES (somente admin gerencia; membros ativos consultam)
DROP POLICY IF EXISTS "barcos_select_active_or_admin" ON public.barcos_buzios;
CREATE POLICY "barcos_select_active_or_admin"
  ON public.barcos_buzios FOR SELECT
  TO authenticated
  USING (public.is_active_member() OR public.is_admin());

DROP POLICY IF EXISTS "barcos_admin_all" ON public.barcos_buzios;
CREATE POLICY "barcos_admin_all"
  ON public.barcos_buzios FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "barco_part_select_own_or_admin" ON public.barco_participantes;
CREATE POLICY "barco_part_select_own_or_admin"
  ON public.barco_participantes FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR (profile_id = auth.uid() AND public.is_active_member())
  );

DROP POLICY IF EXISTS "barco_part_admin_all" ON public.barco_participantes;
CREATE POLICY "barco_part_admin_all"
  ON public.barco_participantes FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- OBRIGACOES (somente admin lança/edita; médium ativo lê as próprias; inativo bloqueado)
DROP POLICY IF EXISTS "obrigacoes_select_active_own_or_admin" ON public.obrigacoes;
CREATE POLICY "obrigacoes_select_active_own_or_admin"
  ON public.obrigacoes FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR (medium_id = auth.uid() AND public.is_active_member())
  );

DROP POLICY IF EXISTS "obrigacoes_admin_insert" ON public.obrigacoes;
CREATE POLICY "obrigacoes_admin_insert"
  ON public.obrigacoes FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "obrigacoes_admin_update" ON public.obrigacoes;
CREATE POLICY "obrigacoes_admin_update"
  ON public.obrigacoes FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "obrigacoes_admin_delete" ON public.obrigacoes;
CREATE POLICY "obrigacoes_admin_delete"
  ON public.obrigacoes FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- MENSALIDADES & PAGAMENTOS_MENSALIDADE
DROP POLICY IF EXISTS "mensalidades_select_active_own_or_admin" ON public.mensalidades;
CREATE POLICY "mensalidades_select_active_own_or_admin"
  ON public.mensalidades FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR (medium_id = auth.uid() AND public.is_active_member())
  );

DROP POLICY IF EXISTS "mensalidades_admin_all" ON public.mensalidades;
CREATE POLICY "mensalidades_admin_all"
  ON public.mensalidades FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "pagamentos_select_active_own_or_admin" ON public.pagamentos_mensalidade;
CREATE POLICY "pagamentos_select_active_own_or_admin"
  ON public.pagamentos_mensalidade FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR (medium_id = auth.uid() AND public.is_active_member())
  );

DROP POLICY IF EXISTS "pagamentos_insert_active_own_or_admin" ON public.pagamentos_mensalidade;
CREATE POLICY "pagamentos_insert_active_own_or_admin"
  ON public.pagamentos_mensalidade FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (
      medium_id = auth.uid()
      AND public.is_active_member()
      AND status_validacao = 'pendente'
      AND validado_por IS NULL
    )
  );

DROP POLICY IF EXISTS "pagamentos_admin_update_delete" ON public.pagamentos_mensalidade;
CREATE POLICY "pagamentos_admin_update_delete"
  ON public.pagamentos_mensalidade FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "pagamentos_admin_delete" ON public.pagamentos_mensalidade;
CREATE POLICY "pagamentos_admin_delete"
  ON public.pagamentos_mensalidade FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- TERMOS_ASSINADOS
DROP POLICY IF EXISTS "termos_select_active_own_or_admin" ON public.termos_assinados;
CREATE POLICY "termos_select_active_own_or_admin"
  ON public.termos_assinados FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR (profile_id = auth.uid() AND public.is_active_member())
  );

DROP POLICY IF EXISTS "termos_insert_active_own_or_admin" ON public.termos_assinados;
CREATE POLICY "termos_insert_active_own_or_admin"
  ON public.termos_assinados FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (profile_id = auth.uid() AND public.is_active_member() AND aceito = true)
  );

-- APOSTILA_CONTEUDOS (BLOQUEIO IMEDIATO PARA INATIVOS E CONSULENTES)
DROP POLICY IF EXISTS "apostila_select_only_active_mediuns" ON public.apostila_conteudos;
CREATE POLICY "apostila_select_only_active_mediuns"
  ON public.apostila_conteudos FOR SELECT
  TO authenticated
  USING (public.is_active_medium_or_admin());

DROP POLICY IF EXISTS "apostila_admin_all" ON public.apostila_conteudos;
CREATE POLICY "apostila_admin_all"
  ON public.apostila_conteudos FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- EVENTOS_CALENDARIO & COMUNICADOS (públicos abertos; 'mediuns' bloqueado para inativos)
DROP POLICY IF EXISTS "eventos_select_visibility" ON public.eventos_calendario;
CREATE POLICY "eventos_select_visibility"
  ON public.eventos_calendario FOR SELECT
  TO anon, authenticated
  USING (
    visibilidade = 'publico'
    OR (visibilidade = 'mediuns' AND public.is_active_member())
  );

DROP POLICY IF EXISTS "eventos_admin_all" ON public.eventos_calendario;
CREATE POLICY "eventos_admin_all"
  ON public.eventos_calendario FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "comunicados_select_visibility" ON public.comunicados;
CREATE POLICY "comunicados_select_visibility"
  ON public.comunicados FOR SELECT
  TO anon, authenticated
  USING (
    visibilidade = 'publico'
    OR (visibilidade = 'mediuns' AND public.is_active_member())
  );

DROP POLICY IF EXISTS "comunicados_admin_all" ON public.comunicados;
CREATE POLICY "comunicados_admin_all"
  ON public.comunicados FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- MENSAGENS_DIRECAO (canal privado com Pai Felipe / Direção, sem fórum público)
DROP POLICY IF EXISTS "mensagens_select_own_or_admin" ON public.mensagens_direcao;
CREATE POLICY "mensagens_select_own_or_admin"
  ON public.mensagens_direcao FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR (remetente_id = auth.uid() AND public.is_active_member())
  );

DROP POLICY IF EXISTS "mensagens_insert_active_own" ON public.mensagens_direcao;
CREATE POLICY "mensagens_insert_active_own"
  ON public.mensagens_direcao FOR INSERT
  TO authenticated
  WITH CHECK (
    remetente_id = auth.uid()
    AND (public.is_active_member() OR public.is_admin())
    AND resposta_direcao IS NULL
  );

DROP POLICY IF EXISTS "mensagens_admin_reply" ON public.mensagens_direcao;
CREATE POLICY "mensagens_admin_reply"
  ON public.mensagens_direcao FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 4. STORAGE BUCKETS & POLÍTICAS DE ACESSO
-- ============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('public-assets', 'public-assets', true),
  ('comprovantes-pix', 'comprovantes-pix', false),
  ('assinaturas-digitais', 'assinaturas-digitais', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'profile-photos',
  'profile-photos',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Bucket privado: cada médium acessa somente sua foto; admins podem consultar todas.
DROP POLICY IF EXISTS "profile_photos_select_own_or_admin" ON storage.objects;
CREATE POLICY "profile_photos_select_own_or_admin"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'profile-photos'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS "profile_photos_insert_own_or_admin" ON storage.objects;
CREATE POLICY "profile_photos_insert_own_or_admin"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'profile-photos'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] = auth.uid()::text
        AND public.is_active_medium_or_admin()
      )
    )
  );

DROP POLICY IF EXISTS "profile_photos_update_own_or_admin" ON storage.objects;
CREATE POLICY "profile_photos_update_own_or_admin"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'profile-photos'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] = auth.uid()::text
        AND public.is_active_medium_or_admin()
      )
    )
  )
  WITH CHECK (
    bucket_id = 'profile-photos'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] = auth.uid()::text
        AND public.is_active_medium_or_admin()
      )
    )
  );

-- Bucket: public-assets (leitura pública, escrita somente admin)
DROP POLICY IF EXISTS "public_assets_read" ON storage.objects;
CREATE POLICY "public_assets_read"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'public-assets');

DROP POLICY IF EXISTS "public_assets_admin_write" ON storage.objects;
CREATE POLICY "public_assets_admin_write"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'public-assets' AND public.is_admin());

DROP POLICY IF EXISTS "public_assets_admin_update" ON storage.objects;
CREATE POLICY "public_assets_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'public-assets' AND public.is_admin());

DROP POLICY IF EXISTS "public_assets_admin_delete" ON storage.objects;
CREATE POLICY "public_assets_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'public-assets' AND public.is_admin());

-- Bucket: comprovantes-pix (privado; caminho <user_id>/arquivo)
DROP POLICY IF EXISTS "comprovantes_pix_select" ON storage.objects;
CREATE POLICY "comprovantes_pix_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'comprovantes-pix'
    AND (
      public.is_admin()
      OR ((storage.foldername(name))[1] = auth.uid()::text AND public.is_active_member())
    )
  );

DROP POLICY IF EXISTS "comprovantes_pix_insert" ON storage.objects;
CREATE POLICY "comprovantes_pix_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'comprovantes-pix'
    AND (
      public.is_admin()
      OR ((storage.foldername(name))[1] = auth.uid()::text AND public.is_active_member())
    )
  );

DROP POLICY IF EXISTS "comprovantes_pix_admin_delete" ON storage.objects;
CREATE POLICY "comprovantes_pix_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'comprovantes-pix' AND public.is_admin());

-- Bucket: assinaturas-digitais (privado; caminho <user_id>/arquivo)
DROP POLICY IF EXISTS "assinaturas_select" ON storage.objects;
CREATE POLICY "assinaturas_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'assinaturas-digitais'
    AND (
      public.is_admin()
      OR ((storage.foldername(name))[1] = auth.uid()::text AND public.is_active_member())
    )
  );

DROP POLICY IF EXISTS "assinaturas_insert" ON storage.objects;
CREATE POLICY "assinaturas_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'assinaturas-digitais'
    AND (
      public.is_admin()
      OR ((storage.foldername(name))[1] = auth.uid()::text AND public.is_active_member())
    )
  );

-- ============================================================================
-- 5. DADOS INICIAIS SUGERIDOS (SEED SEGURO / IDEMPOTENTE)
-- ============================================================================

INSERT INTO public.apostila_conteudos (categoria, titulo, conteudo, ordem)
SELECT * FROM (
  VALUES
    ('fundamentos', 'Os Sete Princípios da Corrente do TUPTA',
     'A corrente mediúnica sustenta-se na disciplina, humildade, caridade gratuita, sigilo sobre atendimentos, pontualidade nas giras, preparo prévio com banhos de ervas e respeito absoluto à hierarquia espiritual da casa.', 1),
    ('fundamentos', 'Conduta no Congá e Preparação Pré-Gira',
     'Antes de adentrar o Congá, o médium deve manter jejum leve de carnes vermelhas e álcool nas 24h anteriores, vestir branco limpo e passado, retirar calçados e bater cabeça com concentração e respeito aos Orixás e Guias.', 2),
    ('pontos', 'Ponto de Abertura dos Trabalhos',
     'Eu abro a nossa gira com Deus e Nossa Senhora / Eu abro a nossa gira, Samborê Pemba, folha da Jurema / Pai Tomé das Almas vem nos abençoar / Trazendo paz e luz pro nosso congá.', 1),
    ('ervas_banhos', 'Banho de Descarrego e Limpeza Energética',
     'Ervas indicadas: Arruda, Guiné, Alecrim e Espada-de-São-Jorge (maceradas em água morna ou fria). Derramar do pescoço para baixo após o banho de higiene, pedindo limpeza de miasmas e renovação espiritual.', 1),
    ('orixas', 'Oxalá e a Cor Branca na Tenda',
     'Oxalá rege a paz, a fé e o equilíbrio de toda a casa. O uso do traje branco simboliza a entrega humilde ao trabalho de caridade e a neutralidade vibratória do médium durante a incorporação.', 1)
) AS seed(categoria, titulo, conteudo, ordem)
WHERE NOT EXISTS (SELECT 1 FROM public.apostila_conteudos LIMIT 1);

-- ============================================================================
-- 6. MÓDULO DE APOSTILAS EM PDF E LIBERAÇÃO INDIVIDUAL POR MÉDIUM
-- ============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('apostilas-pdf', 'apostilas-pdf', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "apostilas_pdf_admin_all" ON storage.objects;
CREATE POLICY "apostilas_pdf_admin_all"
  ON storage.objects FOR ALL
  TO authenticated
  USING (bucket_id = 'apostilas-pdf' AND public.is_admin())
  WITH CHECK (bucket_id = 'apostilas-pdf' AND public.is_admin());

DROP POLICY IF EXISTS "apostilas_pdf_medium_read" ON storage.objects;
CREATE POLICY "apostilas_pdf_medium_read"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'apostilas-pdf'
    AND (
      public.is_admin()
      OR (
        public.is_active_member()
        AND EXISTS (
          SELECT 1
          FROM public.apostilas_pdf ap
          JOIN public.apostilas_liberacoes al ON al.apostila_id = ap.id
          WHERE ap.arquivo_path = storage.objects.name
            AND ap.ativo = true
            AND al.medium_id = auth.uid()
        )
      )
    )
  );

CREATE TABLE IF NOT EXISTS public.apostilas_pdf (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  titulo text NOT NULL,
  subtitulo text DEFAULT '',
  arquivo_path text NOT NULL,
  total_paginas integer DEFAULT 0,
  ordem integer NOT NULL DEFAULT 1,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.apostilas_liberacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  apostila_id uuid NOT NULL REFERENCES public.apostilas_pdf(id) ON DELETE CASCADE,
  medium_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  liberado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  liberado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (apostila_id, medium_id)
);

ALTER TABLE public.apostilas_pdf ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apostilas_liberacoes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "apostilas_pdf_select_authorized" ON public.apostilas_pdf;
CREATE POLICY "apostilas_pdf_select_authorized"
  ON public.apostilas_pdf FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR (
      public.is_active_member()
      AND EXISTS (
        SELECT 1 FROM public.apostilas_liberacoes al
        WHERE al.apostila_id = apostilas_pdf.id
          AND al.medium_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "apostilas_pdf_admin_write" ON public.apostilas_pdf;
CREATE POLICY "apostilas_pdf_admin_write"
  ON public.apostilas_pdf FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "apostilas_lib_admin_all" ON public.apostilas_liberacoes;
CREATE POLICY "apostilas_lib_admin_all"
  ON public.apostilas_liberacoes FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "apostilas_lib_medium_select" ON public.apostilas_liberacoes;
CREATE POLICY "apostilas_lib_medium_select"
  ON public.apostilas_liberacoes FOR SELECT
  TO authenticated
  USING (medium_id = auth.uid() AND public.is_active_member());

ALTER TABLE public.termos_assinados
  DROP CONSTRAINT IF EXISTS termos_assinados_tipo_termo_check;

INSERT INTO public.apostilas_pdf (slug, titulo, subtitulo, arquivo_path, total_paginas, ordem)
VALUES
  ('iniciantes', 'Apostila de Estudo para Médiuns Iniciantes', 'Fundamentos da Umbanda, raízes Bantu e Gêge, Orixás, Sete Linhas, velas, guias e conduta.', 'apostila-iniciantes.pdf', 54, 1),
  ('desenvolvimento', 'Apostila para Médiuns em Desenvolvimento', 'Abertura de trabalhos, cruzamento da banda, pontos cantados, banhos de descarrego e preceitos.', 'apostila-desenvolvimento.pdf', 61, 2),
  ('limpeza', 'Passo a Passo de Limpeza da T.U.P.T.A.', 'Escala de quartas e sábados e procedimentos ritualísticos de limpeza por setor do terreiro.', 'apostila-limpeza.pdf', 11, 3)
ON CONFLICT (slug) DO NOTHING;

-- ============================================================================
-- 7. SPRINT 2 — AUDITORIA DE APOSTILAS, DIÁRIO PRIVADO, CAIXA, ESCALAS E PUSH
-- ============================================================================

-- 7.1 Logs de auditoria de leitura e download das apostilas
CREATE TABLE IF NOT EXISTS public.apostilas_logs_acesso (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  apostila_id uuid NOT NULL REFERENCES public.apostilas_pdf(id) ON DELETE CASCADE,
  medium_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  acao text NOT NULL CHECK (acao IN ('leitura_online', 'download_pdf')),
  user_agent text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.apostilas_logs_acesso ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "apostilas_logs_insert_own" ON public.apostilas_logs_acesso;
CREATE POLICY "apostilas_logs_insert_own"
  ON public.apostilas_logs_acesso FOR INSERT
  TO authenticated
  WITH CHECK (medium_id = auth.uid() AND public.is_active_member());

DROP POLICY IF EXISTS "apostilas_logs_admin_select" ON public.apostilas_logs_acesso;
CREATE POLICY "apostilas_logs_admin_select"
  ON public.apostilas_logs_acesso FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- 7.2 Diário Espiritual Privado Estruturado (acesso estrito ao próprio médium)
CREATE TABLE IF NOT EXISTS public.diario_espiritual_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  medium_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  data_gira date NOT NULL DEFAULT CURRENT_DATE,
  linha text NOT NULL,
  entidade text DEFAULT '',
  orientacoes text NOT NULL,
  firmezas text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.diario_espiritual_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "diario_entries_own_all" ON public.diario_espiritual_entries;
CREATE POLICY "diario_entries_own_all"
  ON public.diario_espiritual_entries FOR ALL
  TO authenticated
  USING (medium_id = auth.uid() AND public.is_active_member())
  WITH CHECK (medium_id = auth.uid() AND public.is_active_member());

-- 7.3 Fluxo de Caixa & Fundo Pró-Terreno
CREATE TABLE IF NOT EXISTS public.fluxo_caixa (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo text NOT NULL CHECK (tipo IN ('entrada', 'saida')),
  categoria text NOT NULL,
  descricao text NOT NULL,
  valor numeric(10,2) NOT NULL CHECK (valor > 0),
  data date NOT NULL DEFAULT CURRENT_DATE,
  fundo_terreno boolean NOT NULL DEFAULT false,
  registrado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.fluxo_caixa ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "fluxo_caixa_admin_all" ON public.fluxo_caixa;
CREATE POLICY "fluxo_caixa_admin_all"
  ON public.fluxo_caixa FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7.4 Escala de Limpeza e Voluntários
CREATE TABLE IF NOT EXISTS public.escalas_limpeza (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  data date NOT NULL,
  turno text NOT NULL,
  setor text NOT NULL,
  voluntarios text[] NOT NULL DEFAULT '{}',
  observacoes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.escalas_limpeza ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "escalas_limpeza_select_active" ON public.escalas_limpeza;
CREATE POLICY "escalas_limpeza_select_active"
  ON public.escalas_limpeza FOR SELECT
  TO authenticated
  USING (public.is_active_member());

DROP POLICY IF EXISTS "escalas_limpeza_admin_write" ON public.escalas_limpeza;
CREATE POLICY "escalas_limpeza_admin_write"
  ON public.escalas_limpeza FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7.5 Inscrições Web Push (TUPTA-02)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint text UNIQUE NOT NULL,
  p256dh text DEFAULT '',
  auth_key text DEFAULT '',
  user_agent text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "push_sub_own_all" ON public.push_subscriptions;
CREATE POLICY "push_sub_own_all"
  ON public.push_subscriptions FOR ALL
  TO authenticated
  USING (profile_id = auth.uid())
  WITH CHECK (profile_id = auth.uid());

-- 7.6 Log de Importação e Conciliação de Extrato Bancário (TUPTA-24)
CREATE TABLE IF NOT EXISTS public.conciliacao_extrato_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hash_transacao text UNIQUE NOT NULL,
  data_transacao date NOT NULL,
  descricao text NOT NULL,
  valor numeric(10,2) NOT NULL,
  tipo_movimento text NOT NULL CHECK (tipo_movimento IN ('credito', 'debito')),
  acao_aplicada text NOT NULL CHECK (acao_aplicada IN ('mensalidade', 'fluxo_caixa', 'ignorado')),
  referencia_id uuid,
  importado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.conciliacao_extrato_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "conciliacao_extrato_admin_all" ON public.conciliacao_extrato_log;
CREATE POLICY "conciliacao_extrato_admin_all"
  ON public.conciliacao_extrato_log FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7.7 Fila de Atendimento de Consulentes e Quadro em Tempo Real (TUPTA-26)
CREATE TABLE IF NOT EXISTS public.fila_gira_sessoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id uuid REFERENCES public.eventos_calendario(id) ON DELETE SET NULL,
  titulo_gira text NOT NULL,
  data_gira date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'encerrada')),
  hora_abertura time,
  hora_fechamento time,
  cambono_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  limite_online_hora text NOT NULL DEFAULT '19:30',
  limite_presencial_hora text NOT NULL DEFAULT '20:00',
  aberta_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.fila_gira_sessoes
  ADD COLUMN IF NOT EXISTS evento_id uuid REFERENCES public.eventos_calendario(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS hora_abertura time,
  ADD COLUMN IF NOT EXISTS hora_fechamento time,
  ADD COLUMN IF NOT EXISTS cambono_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_fila_gira_sessoes_evento
  ON public.fila_gira_sessoes(evento_id)
  WHERE evento_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.fila_gira_entidades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sessao_id uuid NOT NULL REFERENCES public.fila_gira_sessoes(id) ON DELETE CASCADE,
  nome_entidade text NOT NULL,
  linha_trabalho text DEFAULT '',
  medium_responsavel text DEFAULT '',
  ativa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.fila_gira_atendimentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sessao_id uuid NOT NULL REFERENCES public.fila_gira_sessoes(id) ON DELETE CASCADE,
  entidade_id uuid REFERENCES public.fila_gira_entidades(id) ON DELETE SET NULL,
  consulente_nome text NOT NULL,
  canal_origem text NOT NULL DEFAULT 'presencial' CHECK (canal_origem IN ('online', 'presencial')),
  status text NOT NULL DEFAULT 'aguardando' CHECK (status IN ('aguardando', 'em_atendimento', 'finalizado')),
  observacao_cambono text DEFAULT '',
  ordem integer NOT NULL DEFAULT 1,
  chamado_em timestamptz,
  finalizado_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS public.fila_gira_atendimentos_ordem_seq;
ALTER SEQUENCE public.fila_gira_atendimentos_ordem_seq
  OWNED BY public.fila_gira_atendimentos.ordem;
ALTER TABLE public.fila_gira_atendimentos
  ALTER COLUMN ordem SET DEFAULT nextval('public.fila_gira_atendimentos_ordem_seq');
GRANT USAGE ON SEQUENCE public.fila_gira_atendimentos_ordem_seq TO anon, authenticated;
SELECT setval(
  'public.fila_gira_atendimentos_ordem_seq',
  COALESCE((SELECT MAX(ordem) FROM public.fila_gira_atendimentos), 0) + 1,
  false
);

ALTER TABLE public.fila_gira_sessoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fila_gira_entidades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fila_gira_atendimentos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "fila_sessoes_public_select" ON public.fila_gira_sessoes;
CREATE POLICY "fila_sessoes_public_select"
  ON public.fila_gira_sessoes FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "fila_sessoes_admin_write" ON public.fila_gira_sessoes;
CREATE POLICY "fila_sessoes_admin_write"
  ON public.fila_gira_sessoes FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "fila_entidades_select" ON public.fila_gira_entidades;
CREATE POLICY "fila_entidades_select"
  ON public.fila_gira_entidades FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "fila_entidades_admin_write" ON public.fila_gira_entidades;
CREATE POLICY "fila_entidades_admin_write"
  ON public.fila_gira_entidades FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "fila_entidades_cambono_manage" ON public.fila_gira_entidades;
CREATE POLICY "fila_entidades_cambono_manage"
  ON public.fila_gira_entidades FOR ALL
  TO authenticated
  USING (
    public.is_active_medium_or_admin()
    AND EXISTS (
      SELECT 1
      FROM public.fila_gira_sessoes s
      WHERE s.id = sessao_id
        AND s.cambono_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_active_medium_or_admin()
    AND EXISTS (
      SELECT 1
      FROM public.fila_gira_sessoes s
      WHERE s.id = sessao_id
        AND s.cambono_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "fila_atend_public_select" ON public.fila_gira_atendimentos;
DROP POLICY IF EXISTS "fila_atend_manager_select" ON public.fila_gira_atendimentos;
CREATE POLICY "fila_atend_manager_select"
  ON public.fila_gira_atendimentos FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR (
      public.is_active_medium_or_admin()
      AND EXISTS (
        SELECT 1
        FROM public.fila_gira_sessoes s
        WHERE s.id = sessao_id
          AND s.cambono_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "fila_atend_public_insert_online" ON public.fila_gira_atendimentos;
CREATE POLICY "fila_atend_public_insert_online"
  ON public.fila_gira_atendimentos FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    canal_origem = 'online'
    AND status = 'aguardando'
    AND EXISTS (
      SELECT 1
      FROM public.fila_gira_sessoes s
      WHERE s.id = sessao_id
        AND s.status = 'aberta'
        AND s.data_gira = (now() AT TIME ZONE 'America/Sao_Paulo')::date
        AND (s.hora_abertura IS NULL OR (now() AT TIME ZONE 'America/Sao_Paulo')::time >= s.hora_abertura)
        AND (s.hora_fechamento IS NULL OR (now() AT TIME ZONE 'America/Sao_Paulo')::time < s.hora_fechamento)
    )
  );

DROP POLICY IF EXISTS "fila_atend_cambono_insert_presencial" ON public.fila_gira_atendimentos;
CREATE POLICY "fila_atend_cambono_insert_presencial"
  ON public.fila_gira_atendimentos FOR INSERT
  TO authenticated
  WITH CHECK (
    canal_origem = 'presencial'
    AND status = 'aguardando'
    AND public.is_active_medium_or_admin()
    AND EXISTS (
      SELECT 1
      FROM public.fila_gira_sessoes s
      WHERE s.id = sessao_id
        AND s.status = 'aberta'
        AND s.cambono_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "fila_atend_admin_manage" ON public.fila_gira_atendimentos;
CREATE POLICY "fila_atend_admin_manage"
  ON public.fila_gira_atendimentos FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "fila_atend_cambono_update" ON public.fila_gira_atendimentos;
CREATE POLICY "fila_atend_cambono_update"
  ON public.fila_gira_atendimentos FOR UPDATE
  TO authenticated
  USING (
    public.is_active_medium_or_admin()
    AND EXISTS (
      SELECT 1
      FROM public.fila_gira_sessoes s
      WHERE s.id = sessao_id
        AND s.cambono_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_active_medium_or_admin()
    AND EXISTS (
      SELECT 1
      FROM public.fila_gira_sessoes s
      WHERE s.id = sessao_id
        AND s.cambono_id = auth.uid()
    )
  );

-- 7.8 Controle de Presença em Giras e Trabalhos (TUPTA-25)
CREATE TABLE IF NOT EXISTS public.presenca_giras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  data_gira date NOT NULL DEFAULT CURRENT_DATE,
  titulo_gira text NOT NULL,
  medium_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'presente' CHECK (status IN ('presente', 'justificado', 'falta')),
  justificativa text DEFAULT '',
  registrado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(data_gira, titulo_gira, medium_id)
);

ALTER TABLE public.presenca_giras ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "presenca_giras_select_own_or_admin" ON public.presenca_giras;
CREATE POLICY "presenca_giras_select_own_or_admin"
  ON public.presenca_giras FOR SELECT
  TO authenticated
  USING (medium_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "presenca_giras_admin_all" ON public.presenca_giras;
CREATE POLICY "presenca_giras_admin_all"
  ON public.presenca_giras FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7.9 Guia Digital de Banhos e Ervas de Axé (TUPTA-27)
CREATE TABLE IF NOT EXISTS public.banho_ervas_catalogo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  finalidade text NOT NULL CHECK (finalidade IN ('descarrego', 'equilibrio', 'firmeza', 'prosperidade')),
  orixas_linhas text NOT NULL DEFAULT '',
  ervas text NOT NULL,
  preparo text NOT NULL,
  restricoes text DEFAULT '',
  visibilidade text NOT NULL DEFAULT 'mediuns' CHECK (visibilidade IN ('publico', 'mediuns')),
  criado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.banho_ervas_catalogo ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "banhos_select_public_or_active" ON public.banho_ervas_catalogo;
CREATE POLICY "banhos_select_public_or_active"
  ON public.banho_ervas_catalogo FOR SELECT
  TO anon, authenticated
  USING (visibilidade = 'publico' OR public.is_active_member());

DROP POLICY IF EXISTS "banhos_admin_all" ON public.banho_ervas_catalogo;
CREATE POLICY "banhos_admin_all"
  ON public.banho_ervas_catalogo FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7.10 Central de Notificações In-App, Web Push e Lembretes Automáticos (TUPTA-28 / Bloco 2C)
CREATE TABLE IF NOT EXISTS public.notificacoes_app (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  destinatario_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  categoria text NOT NULL DEFAULT 'geral' CHECK (categoria IN ('mensalidade', 'gira', 'escala', 'comunicado', 'geral')),
  titulo text NOT NULL,
  mensagem text NOT NULL,
  rota_destino text DEFAULT 'medium-home',
  lida boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notificacoes_app ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notificacoes_select_own_or_broadcast" ON public.notificacoes_app;
CREATE POLICY "notificacoes_select_own_or_broadcast"
  ON public.notificacoes_app FOR SELECT
  TO authenticated
  USING (destinatario_id IS NULL OR destinatario_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "notificacoes_update_own" ON public.notificacoes_app;
CREATE POLICY "notificacoes_update_own"
  ON public.notificacoes_app FOR UPDATE
  TO authenticated
  USING (destinatario_id = auth.uid() OR public.is_admin())
  WITH CHECK (destinatario_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "notificacoes_admin_insert" ON public.notificacoes_app;
CREATE POLICY "notificacoes_admin_insert"
  ON public.notificacoes_app FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.lembretes_regras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave text UNIQUE NOT NULL,
  titulo text NOT NULL,
  descricao text NOT NULL,
  antecedencia_dias integer NOT NULL DEFAULT 3,
  ativo boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.lembretes_regras ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "lembretes_regras_select_auth" ON public.lembretes_regras;
CREATE POLICY "lembretes_regras_select_auth"
  ON public.lembretes_regras FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "lembretes_regras_admin_all" ON public.lembretes_regras;
CREATE POLICY "lembretes_regras_admin_all"
  ON public.lembretes_regras FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
