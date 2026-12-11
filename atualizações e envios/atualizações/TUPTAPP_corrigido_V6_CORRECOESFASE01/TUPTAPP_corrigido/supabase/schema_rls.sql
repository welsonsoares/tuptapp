-- ============================================================================
-- TUPTAPP — Schema Completo + Políticas RLS (Item 1 e Item 2 da Checklist)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Tabela de Membros
CREATE TABLE IF NOT EXISTS public.membros (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  nome TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  telefone TEXT,
  role TEXT NOT NULL DEFAULT 'membro' CHECK (role IN ('admin', 'tesoureiro', 'membro')),
  barco TEXT DEFAULT 'Geral',
  status TEXT NOT NULL DEFAULT 'ativo',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Fila Pública de Visitantes
CREATE TABLE IF NOT EXISTS public.visitantes_fila (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nome TEXT NOT NULL,
  email TEXT NOT NULL,
  telefone TEXT NOT NULL,
  data_nascimento DATE,
  tipo_interesse TEXT NOT NULL,
  observacoes TEXT,
  status TEXT NOT NULL DEFAULT 'aguardando',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Pagamentos / Comprovantes Pix
CREATE TABLE IF NOT EXISTS public.pagamentos (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  membro_id UUID REFERENCES public.membros(id) ON DELETE CASCADE,
  categoria TEXT NOT NULL,
  competencia TEXT NOT NULL,
  valor NUMERIC(10,2) NOT NULL,
  codigo_pix TEXT,
  comprovante_path TEXT,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovado', 'rejeitado')),
  validado_por UUID REFERENCES auth.users(id),
  validado_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Fluxo de Caixa (Balancete TUPTA-20)
CREATE TABLE IF NOT EXISTS public.fluxo_caixa (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  data_movimento DATE NOT NULL,
  descricao TEXT NOT NULL,
  categoria TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('receita', 'despesa')),
  valor NUMERIC(10,2) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Apostilas & Liberações Individuais
CREATE TABLE IF NOT EXISTS public.apostilas (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  titulo TEXT NOT NULL,
  nivel TEXT NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.apostilas_liberacoes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  apostila_id UUID REFERENCES public.apostilas(id) ON DELETE CASCADE,
  membro_id UUID REFERENCES public.membros(id) ON DELETE CASCADE,
  termo_assinado_em TIMESTAMPTZ,
  assinatura_hash TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(apostila_id, membro_id)
);

-- 6. Escalas & Diário Espiritual
CREATE TABLE IF NOT EXISTS public.escalas_limpeza (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  data_escala DATE NOT NULL,
  atividade TEXT NOT NULL,
  membro_id UUID REFERENCES public.membros(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.diario_espiritual (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  membro_id UUID REFERENCES public.membros(id) ON DELETE CASCADE,
  conteudo TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- HABILITAR ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.membros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitantes_fila ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pagamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fluxo_caixa ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apostilas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apostilas_liberacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.escalas_limpeza ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diario_espiritual ENABLE ROW LEVEL SECURITY;

-- Função auxiliar de perfil administrativo
CREATE OR REPLACE FUNCTION public.is_admin_or_tesoureiro()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.membros
    WHERE user_id = auth.uid() AND role IN ('admin', 'tesoureiro')
  );
$$ LANGUAGE sql SECURITY DEFINER;

-- ITEM 1: Cadastro público insere apenas na fila; SELECT restrito a admins
CREATE POLICY "visitantes_public_insert" ON public.visitantes_fila
  FOR INSERT TO anon, authenticated WITH CHECK (status = 'aguardando');

CREATE POLICY "visitantes_admin_select_update" ON public.visitantes_fila
  FOR ALL TO authenticated USING (public.is_admin_or_tesoureiro());

-- Perfis restritos na tabela membros
CREATE POLICY "membros_self_read" ON public.membros
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin_or_tesoureiro());

CREATE POLICY "membros_admin_manage" ON public.membros
  FOR ALL TO authenticated USING (public.is_admin_or_tesoureiro());

-- ITEM 3: Pagamentos (Membro vê os seus; Admin/Tesoureiro vê e valida todos)
CREATE POLICY "pagamentos_read" ON public.pagamentos
  FOR SELECT TO authenticated USING (
    public.is_admin_or_tesoureiro() OR
    membro_id IN (SELECT id FROM public.membros WHERE user_id = auth.uid())
  );

CREATE POLICY "pagamentos_insert_own" ON public.pagamentos
  FOR INSERT TO authenticated WITH CHECK (
    membro_id IN (SELECT id FROM public.membros WHERE user_id = auth.uid())
  );

CREATE POLICY "pagamentos_admin_update" ON public.pagamentos
  FOR UPDATE TO authenticated USING (public.is_admin_or_tesoureiro());

-- Fluxo de Caixa (Transparência para membros autenticados; escrita para admin/tesoureiro)
CREATE POLICY "fluxo_read_auth" ON public.fluxo_caixa
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "fluxo_write_admin" ON public.fluxo_caixa
  FOR ALL TO authenticated USING (public.is_admin_or_tesoureiro());

-- Apostilas Liberações
CREATE POLICY "liberacoes_read_own" ON public.apostilas_liberacoes
  FOR SELECT TO authenticated USING (
    public.is_admin_or_tesoureiro() OR
    membro_id IN (SELECT id FROM public.membros WHERE user_id = auth.uid())
  );

CREATE POLICY "liberacoes_sign_own" ON public.apostilas_liberacoes
  FOR UPDATE TO authenticated USING (
    membro_id IN (SELECT id FROM public.membros WHERE user_id = auth.uid())
  );

CREATE POLICY "apostilas_read_liberadas" ON public.apostilas
  FOR SELECT TO authenticated USING (
    public.is_admin_or_tesoureiro() OR
    id IN (
      SELECT apostila_id FROM public.apostilas_liberacoes al
      JOIN public.membros m ON m.id = al.membro_id
      WHERE m.user_id = auth.uid()
    )
  );

-- ITEM 2: Policy do bucket privado 'apostilas-pdf' vinculada à tabela apostilas_liberacoes
INSERT INTO storage.buckets (id, name, public) VALUES ('apostilas-pdf', 'apostilas-pdf', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public) VALUES ('comprovantes-pix', 'comprovantes-pix', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "storage_apostilas_select_liberado" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'apostilas-pdf' AND (
      public.is_admin_or_tesoureiro() OR
      EXISTS (
        SELECT 1
        FROM public.apostilas a
        JOIN public.apostilas_liberacoes al ON al.apostila_id = a.id
        JOIN public.membros m ON m.id = al.membro_id
        WHERE a.storage_path = storage.objects.name
          AND m.user_id = auth.uid()
          AND al.termo_assinado_em IS NOT NULL
      )
    )
  );
