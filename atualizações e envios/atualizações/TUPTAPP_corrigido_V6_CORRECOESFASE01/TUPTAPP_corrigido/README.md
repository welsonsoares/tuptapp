# TUPTAPP — Pacote Consolidado (Fase 1)

## Estrutura do Pacote
- `index.html`, `manifest.json`, `sw.js`, `netlify.toml`: Base PWA e roteamento SPA para deploy no Netlify.
- `css/styles.css`: Interface responsiva e proteção visual (marca d'água) para leitura de apostilas.
- `js/supabase.js`: Cliente Supabase configurado para o projeto `wvxxgyfrnhzuhsmisjky`.
- `js/app.js`: Roteamento por perfil (`public`, `membro`, `tesoureiro`, `admin`).
- `js/views/dashboard.js`: KPIs reais calculados sobre pagamentos validados.
- `js/views/visitantes.js`: Cadastro público na fila de acolhimento/barco.
- `js/views/membros.js`: Aprovação de visitantes e promoção para perfil de membro.
- `js/views/financeiro.js`: Upload e fila administrativa de validação de comprovantes Pix.
- `js/views/balancete.js`: Gráficos (Mensal/Semestral/Anual) e exportação CSV + PDF (`TUPTA-20`).
- `js/views/apostilas.js`: Assinatura digital de termo de confidencialidade e leitura com URL assinada.
- `js/views/escalas.js`: Escalas de limpeza e diário espiritual individual.
- `supabase/schema_rls.sql`: Criação das tabelas, funções e policies RLS (incluindo trava do bucket `apostilas-pdf`).

## Passos para Deploy
1. **Reativar o Supabase:** Acesse o painel do projeto `wvxxgyfrnhzuhsmisjky` e clique em *Restore project* (as políticas RLS e dados permanecem preservados).
2. **Configurar Chave Anon:** Insira a `SUPABASE_ANON_KEY` em `js/supabase.js` (ou injete via snippet/variável no Netlify).
3. **Subir no GitHub / Netlify:** Faça o push dos arquivos da pasta `TUPTAPP_corrigido` para o repositório conectado ao Netlify.
