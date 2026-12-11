import { supabase } from './supabaseClient.js';

export const SupabaseService = {
  /**
   * Busca mensalidades. Se isAdmin = true, traz de todos os médiuns com dados do perfil.
   */
  async getMensalidades({ isAdmin = false, userId = null } = {}) {
    let query = supabase
      .from('mensalidades')
      .select(`
        id,
        membro_id,
        mes_referencia,
        valor,
        status,
        comprovante_path,
        observacao_admin,
        created_at,
        updated_at,
        membro:membros (
          id,
          nome_completo,
          nome_religioso,
          email,
          barco
        )
      `)
      .order('created_at', { ascending: false });

    // Só filtra pelo usuário logado se NÃO for administrador
    if (!isAdmin && userId) {
      query = query.eq('membro_id', userId);
    }

    const { data, error } = await query;
    if (error) {
      console.error('Erro ao buscar mensalidades:', error);
      throw error;
    }
    return data || [];
  },

  /**
   * Gera URL assinada temporária (60 min) para visualizar comprovante em bucket privado
   */
  async getComprovanteSignedUrl(filePath) {
    if (!filePath) return null;

    // Caso já seja uma URL completa (legado), retorna direto
    if (filePath.startsWith('http')) return filePath;

    const { data, error } = await supabase.storage
      .from('comprovantes-pix')
      .createSignedUrl(filePath, 3600);

    if (error) {
      console.error('Erro ao gerar URL assinada do comprovante:', error);
      return null;
    }
    return data.signedUrl;
  },

  /**
   * Valida (aprova ou rejeita) um comprovante Pix
   */
  async validarComprovante(mensalidadeId, novoStatus, adminId, observacao = '') {
    const payload = {
      status: novoStatus, // 'pago' | 'rejeitado' | 'pendente'
      validado_por: adminId,
      validado_em: new Date().toISOString(),
      observacao_admin: observacao
    };

    const { data, error } = await supabase
      .from('mensalidades')
      .update(payload)
      .eq('id', mensalidadeId)
      .select()
      .single();

    if (error) {
      console.error('Erro ao atualizar status do comprovante:', error);
      throw error;
    }
    return data;
  },

  /**
   * Busca totais de membros ativos para compor os KPIs do Dashboard
   */
  async getMembrosAtivosCount() {
    const { count, error } = await supabase
      .from('membros')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'ativo');

    if (error) throw error;
    return count || 0;
  }
};