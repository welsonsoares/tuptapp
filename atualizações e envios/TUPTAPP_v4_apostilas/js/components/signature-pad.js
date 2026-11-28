import { icons } from '../utils/icons.js';
import { escapeHtml } from '../utils/format.js';
import { store } from '../store.js';
import { supabaseService } from '../services/supabase.service.js';
import { openModal, showToast } from './shell.js';

export const TERMOS_CATALOG = {
  lgpd_sigilo: {
    titulo: 'Termo de Sigilo, LGPD e Normas do TUPTA',
    texto:
      'Comprometo-me a manter sigilo absoluto sobre atendimentos, consultas, orientações espirituais, dados pessoais de irmãos de corrente e conteúdos da Apostila Digital do TUPTA. Autorizo o tratamento dos meus dados cadastrais exclusivamente para gestão espiritual e administrativa da Tenda de Umbanda Pai Tomé das Almas, conforme a LGPD (Lei 13.709/2018).'
  },
  barco_buzios: {
    titulo: 'Termo de Compromisso — Barco de Búzios',
    texto:
      'Declaro ciência das orientações, preparos espirituais, lista de materiais e compromissos assumidos ao ingressar no Barco de Búzios e no desenvolvimento mediúnico da casa, respeitando a hierarquia e as normas do TUPTA.'
  },
  mensalidade: {
    titulo: 'Termo de Contribuição Mensal da Corrente',
    texto:
      'Declaro ciência da contribuição mensal destinada à manutenção do terreiro, velas, ervas e obras assistenciais do TUPTA, comprometendo-me a informar previamente à Direção em caso de eventual dificuldade financeira.'
  }
};

export function getTermoMeta(tipoTermo, { customTitle = '', customText = '', apostilaTitulo = '' } = {}) {
  if (customTitle && customText) {
    return { titulo: customTitle, texto: customText };
  }
  if (tipoTermo.startsWith('apostila_pdf_')) {
    const slug = tipoTermo.replace('apostila_pdf_', '');
    const ap = (store.state.apostilasPdf || []).find((a) => a.slug === slug);
    const nomeDoc = apostilaTitulo || ap?.titulo || 'Apostila Oficial da T.U.P.T.A.';
    const nomeMedium = store.state.user?.nome || 'Médium Integrante';
    return {
      titulo: `Termo de Confidencialidade — ${nomeDoc}`,
      texto:
        `Pelo presente instrumento, eu, ${nomeMedium}, filho(a) de fé integrante da corrente mediúnica da Tenda de Umbanda Pai Tomé das Almas (T.U.P.T.A.), declaro estar baixando cópia digital de uso estritamente pessoal e intransferível do material "${nomeDoc}", sob orientação espiritual do Pai no Santo Filipe de Iemanjá.

` +
        `Comprometo-me solenemente a NÃO repassar, compartilhar por aplicativos de mensagens (WhatsApp, e-mail, etc.), imprimir para terceiros, publicar ou divulgar este conteúdo a qualquer pessoa que não seja adepta da casa ou que ainda não possua a obrigação adequada autorizada pela direção espiritual.

` +
        `Estou plenamente ciente de que o descumprimento deste termo acarretará as sanções disciplinares da casa, incluindo a suspensão das atividades mediúnicas, conforme estabelecido nas diretrizes da T.U.P.T.A.`
    };
  }
  return TERMOS_CATALOG[tipoTermo] || TERMOS_CATALOG.lgpd_sigilo;
}

function canvasToBlob(canvas) {
  return new Promise((resolve) => {
    if (canvas.toBlob) {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    } else {
      resolve(null);
    }
  });
}

export function openSignatureModal({
  tipoTermo = 'lgpd_sigilo',
  customTitle = '',
  customText = '',
  apostilaTitulo = '',
  submitLabel = 'Assinar e Salvar Termo',
  onSuccess
} = {}) {
  const termo = getTermoMeta(tipoTermo, { customTitle, customText, apostilaTitulo });

  openModal({
    title: termo.titulo,
    bodyHtml: `
      <div class="list-stack">
        <div class="card-soft" style="font-size:0.84rem;line-height:1.55;color:var(--text-secondary);white-space:pre-line;max-height:210px;overflow-y:auto">
          ${escapeHtml(termo.texto)}
        </div>

        <label class="checkbox-row">
          <input type="checkbox" id="sig-accept-check" />
          <span>Li, compreendi e aceito integralmente o Termo de Sigilo, Confidencialidade e Normas da T.U.P.T.A.</span>
        </label>

        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
            <span class="input-label">Assinatura Manuscrita Digital (dedo ou mouse)</span>
            <button type="button" class="btn-chip" id="sig-clear-btn">Limpar</button>
          </div>
          <div class="signature-pad-wrap">
            <canvas id="sig-canvas" class="signature-canvas"></canvas>
            <span class="signature-hint">Assine dentro do quadro acima</span>
          </div>
        </div>

        <button type="button" class="btn-primary btn-primary--centered" id="sig-save-btn">
          ${icons.pen}
          <span>${escapeHtml(submitLabel)}</span>
        </button>
      </div>
    `,
    onMount: (root, close) => {
      const canvas = root.querySelector('#sig-canvas');
      const ctx = canvas.getContext('2d');
      const clearBtn = root.querySelector('#sig-clear-btn');
      const saveBtn = root.querySelector('#sig-save-btn');
      const acceptCheck = root.querySelector('#sig-accept-check');

      let drawing = false;
      let hasDrawn = false;

      function resizeCanvas() {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.max(window.devicePixelRatio || 1, 1);
        canvas.width = Math.max(rect.width * dpr, 300);
        canvas.height = Math.max(rect.height * dpr, 170);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = '#2B1E14';
      }

      resizeCanvas();

      function getPoint(e) {
        const rect = canvas.getBoundingClientRect();
        return {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top
        };
      }

      canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        canvas.setPointerCapture?.(e.pointerId);
        const pt = getPoint(e);
        drawing = true;
        hasDrawn = true;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
      });

      canvas.addEventListener('pointermove', (e) => {
        if (!drawing) return;
        e.preventDefault();
        const pt = getPoint(e);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
      });

      const stopDrawing = () => {
        drawing = false;
      };
      canvas.addEventListener('pointerup', stopDrawing);
      canvas.addEventListener('pointercancel', stopDrawing);

      clearBtn?.addEventListener('click', () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        hasDrawn = false;
      });

      saveBtn?.addEventListener('click', async () => {
        if (!acceptCheck.checked) {
          showToast('Marque a caixa de aceite do termo para continuar.');
          return;
        }
        if (!hasDrawn) {
          showToast('Desenhe sua assinatura no quadro antes de confirmar.');
          return;
        }

        saveBtn.disabled = true;
        const blob = await canvasToBlob(canvas);
        const dataUrl = canvas.toDataURL('image/png');
        const res = await supabaseService.saveTermSignature({
          tipo_termo: tipoTermo,
          blob,
          dataUrl
        });
        saveBtn.disabled = false;

        if (!res.ok) {
          showToast(`Erro ao salvar assinatura: ${res.error}`);
          return;
        }

        close();
        showToast('Termo assinado e registrado com sucesso!');
        if (typeof onSuccess === 'function') {
          onSuccess(res.record);
        }
      });
    }
  });
}
