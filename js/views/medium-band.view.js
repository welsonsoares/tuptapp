import { icons } from '../utils/icons.js';
import { escapeHtml } from '../utils/format.js';
import { showToast } from '../components/shell.js';
import { store } from '../store.js';
import { supabaseService } from '../services/supabase.service.js';
import { router } from '../router.js';

const BAND_LINES = [
  'Orixá Fronteiro',
  'Orixá Juntó',
  'Preto Velho',
  'Preta Velha',
  'Caboclo',
  'Cabocla',
  'Erê',
  'Boiadeiro',
  'Boiadeira',
  'Marinheiro',
  'Cigano',
  'Cigana',
  'Tranca Rua',
  'Exu de Encruza',
  'Exu de Calunga',
  'Pomba Gira de Encruza',
  'Pomba Gira de Calunga',
  'Exu Mirim',
  'Pomba Gira Cigana',
  'Zé Pilintra',
  'Malandro',
  'Maria Navalha',
  'Malandra'
];

let selectedBandMediumId = '';

export function setBandMediumTarget(mediumId) {
  selectedBandMediumId = String(mediumId || '');
}

function normalizeEntityName(value) {
  return String(value || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function getBandData(user) {
  const saved = user?.orixas_guias?.banda_mediunica;
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
}

function getEntityCatalog(data) {
  const records = [
    ...(Array.isArray(data.catalogoEntidades) ? data.catalogoEntidades : []),
    ...(Array.isArray(data.linhas) ? data.linhas : [])
  ];
  const catalog = new Map();
  records.forEach((record) => {
    const nome = String(record?.nome || record?.nomeEntidade || '').trim();
    const key = normalizeEntityName(nome);
    if (!key) return;
    catalog.set(key, {
      nome,
      qualidadesLinhas: String(record.qualidadesLinhas || record.qualidades || '').trim()
    });
  });
  return [...catalog.values()];
}

export function renderMediumBandView() {
  const user = store.state.user;
  const canEdit = user?.perfil === 'admin';
  if (!canEdit && user?.perfil !== 'medium') {
    return '<div class="page-pad"><div class="card-soft">Esta ficha está disponível para médiuns e administradores.</div></div>';
  }

  const targetMediums = canEdit
    ? store.state.mediums.filter((medium) => medium.role === 'medium')
    : [];
  const target = canEdit
    ? targetMediums.find((medium) => medium.id === selectedBandMediumId) || targetMediums[0]
    : user;
  if (canEdit && !target) {
    return `
      <div class="page-pad medium-band-page">
        <section class="band-page-heading">
          <span class="band-heading-icon">${icons.sparkles}</span>
          <div>
            <h1>Ficha da Banda Mediúnica</h1>
            <p>Preenchimento da ficha no dia do Barco de Búzios.</p>
          </div>
        </section>
        <div class="card-soft">Nenhum médium disponível para preencher a ficha.</div>
      </div>
    `;
  }
  if (canEdit) selectedBandMediumId = target.id;

  const data = getBandData(target);
  const savedLines = Array.isArray(data.linhas) ? data.linhas : [];
  const savedByLine = new Map(savedLines.map((line) => [String(line?.linha || ''), line]));
  const catalog = getEntityCatalog(data);
  const options = catalog
    .map(
      (item) =>
        `<option value="${escapeHtml(item.nome)}"${item.qualidadesLinhas ? ` label="${escapeHtml(item.qualidadesLinhas)}"` : ''}></option>`
    )
    .join('');
  const targetOptions = targetMediums
    .map(
      (medium) =>
        `<option value="${escapeHtml(medium.id)}"${medium.id === target.id ? ' selected' : ''}>${escapeHtml(medium.nome)}</option>`
    )
    .join('');
  const rows = BAND_LINES.map((line, index) => {
    const saved = savedByLine.get(line) || {};
    const entityId = `band-entity-${index}`;
    const qualitiesId = `band-qualities-${index}`;
    return `
      <div class="band-form-row" data-band-row>
        <strong class="band-row-line">${escapeHtml(line)}</strong>
        <div class="band-field-cell">
          <label for="${entityId}">Nome da entidade</label>
          <input id="${entityId}" type="text" ${canEdit ? 'list="band-entity-suggestions"' : 'readonly'}
            data-entity-input value="${escapeHtml(saved.nomeEntidade || '')}"
            placeholder="${canEdit ? 'Digite o nome da entidade' : 'Aguardando preenchimento da Direção'}" autocomplete="off" />
        </div>
        <div class="band-field-cell">
          <label for="${qualitiesId}">Qualidades / Linhas</label>
          <input id="${qualitiesId}" type="text" data-qualities-input ${canEdit ? '' : 'readonly'}
            value="${escapeHtml(saved.qualidadesLinhas || '')}"
            placeholder="${canEdit ? 'Digite as qualidades / falanges' : 'Aguardando preenchimento da Direção'}" />
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="page-pad medium-band-page">
      <section class="band-page-heading">
        <span class="band-heading-icon">${icons.sparkles}</span>
        <div>
          <h1>Ficha da Banda Mediúnica</h1>
          <p>${canEdit
            ? 'Preencha a ficha do médium selecionado no dia do Barco de Búzios.'
            : 'A Direção preenche esta ficha no dia do Barco de Búzios. Aqui você pode consultá-la.'}</p>
        </div>
      </section>

      <form id="medium-band-form">
        ${
          canEdit
            ? `<section class="card band-target-selector">
                <label for="band-target-medium">Médium</label>
                <select id="band-target-medium">${targetOptions}</select>
              </section>`
            : `<div class="card-soft band-readonly-note">Ficha somente para consulta. O preenchimento é feito pela Direção.</div>`
        }
        <section class="card band-medium-info" aria-label="Dados do médium">
          <span class="band-medium-avatar">${icons.user}</span>
          <div class="band-medium-name">
            <h2>${icons.user} Dados do Médium</h2>
            <p><strong>Nome:</strong> ${escapeHtml(target.nome || 'Médium')}</p>
          </div>
          <div class="band-game-date">
            <label for="band-game-date">${icons.calendar} Data do Jogo de Búzios</label>
            <input id="band-game-date" type="date" ${canEdit ? '' : 'disabled'}
              value="${escapeHtml(String(data.dataJogoBuzios || '').slice(0, 10))}" />
          </div>
        </section>

        <section class="card band-sheet-card" aria-labelledby="band-sheet-title">
          <h2 class="band-sheet-title" id="band-sheet-title">${icons.sparkles}<span>${canEdit ? `Ficha de ${escapeHtml(target.nome)}` : 'Minha Banda Mediúnica'}</span></h2>
          ${canEdit ? `<datalist id="band-entity-suggestions">${options}</datalist>` : ''}
          <div class="band-table">
            <div class="band-table-header" aria-hidden="true">
              <span>Linha / Guia</span>
              <span>${icons.user} Nome da Entidade <small>(ex.: Navizala, Pai Tomé, Mariazinha)</small></span>
              <span>${icons.leaf} Qualidades / Linhas</span>
            </div>
            ${rows}
          </div>

          <div class="band-observations">
            <label for="band-observations">${icons.note} Observações Gerais</label>
            <textarea id="band-observations" rows="3" ${canEdit ? '' : 'readonly'}
              placeholder="${canEdit ? 'Registre orientações, particularidades ou complementos da banda mediúnica.' : ''}">${escapeHtml(data.observacoes || '')}</textarea>
          </div>
        </section>

        <div class="band-actions ${canEdit ? '' : 'band-actions--readonly'}">
          ${canEdit ? `<button type="submit" class="btn-primary" id="band-save-button">${icons.save}<span>Salvar Ficha</span></button>` : ''}
          <button type="button" class="btn-secondary" id="band-print-button">${icons.printer}<span>Imprimir</span></button>
        </div>
      </form>
    </div>
  `;
}

export function bindMediumBandEvents(container) {
  const user = store.state.user;
  const canEdit = user?.perfil === 'admin';
  if (!canEdit && user?.perfil !== 'medium') return;

  const target = canEdit
    ? store.state.mediums.find((medium) => medium.id === selectedBandMediumId && medium.role === 'medium')
    : user;
  if (!target) return;

  container.querySelector('#band-target-medium')?.addEventListener('change', (event) => {
    setBandMediumTarget(event.target.value);
    router.render();
  });
  container.querySelector('#band-print-button')?.addEventListener('click', () => window.print());
  if (!canEdit) {
    container.querySelector('#medium-band-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
    });
    return;
  }

  const data = getBandData(target);
  const savedCatalog = getEntityCatalog(data);
  const datalist = container.querySelector('#band-entity-suggestions');
  const getCurrentSuggestions = (activeInput) => {
    const otherRows = Array.from(container.querySelectorAll('[data-entity-input]'))
      .filter((input) => input !== activeInput)
      .map((input) => ({
        nome: input.value.trim(),
        qualidadesLinhas: input.closest('[data-band-row]')?.querySelector('[data-qualities-input]')?.value.trim() || ''
      }));
    return [...savedCatalog, ...otherRows];
  };
  const addSuggestion = (nome, qualidadesLinhas = '') => {
    const normalized = normalizeEntityName(nome);
    if (!normalized || !datalist) return;
    const exists = Array.from(datalist.options).some(
      (option) => normalizeEntityName(option.value) === normalized
    );
    if (exists) return;
    const option = document.createElement('option');
    option.value = nome.trim();
    if (qualidadesLinhas) option.label = qualidadesLinhas;
    datalist.appendChild(option);
  };

  container.querySelectorAll('[data-entity-input]').forEach((input) => {
    const qualitiesInput = input.closest('[data-band-row]')?.querySelector('[data-qualities-input]');
    if (!qualitiesInput) return;

    input.addEventListener('input', () => {
      const key = normalizeEntityName(input.value);
      const suggestion = getCurrentSuggestions(input).find(
        (item) => normalizeEntityName(item.nome || item.nomeEntidade) === key
      );
      if (suggestion && (!qualitiesInput.value.trim() || qualitiesInput.dataset.autofilled === 'true')) {
        qualitiesInput.value = suggestion.qualidadesLinhas || suggestion.qualidades || '';
        qualitiesInput.dataset.autofilled = 'true';
      } else if (!suggestion && qualitiesInput.dataset.autofilled === 'true') {
        qualitiesInput.value = '';
        delete qualitiesInput.dataset.autofilled;
      }
    });

    input.addEventListener('change', () => {
      addSuggestion(input.value, qualitiesInput.value.trim());
    });
    qualitiesInput.addEventListener('input', () => {
      delete qualitiesInput.dataset.autofilled;
    });
  });

  container.querySelector('#medium-band-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const saveButton = container.querySelector('#band-save-button');
    const linhas = Array.from(container.querySelectorAll('[data-band-row]')).map((row, index) => ({
      linha: BAND_LINES[index],
      nomeEntidade: row.querySelector('[data-entity-input]')?.value.trim() || '',
      qualidadesLinhas: row.querySelector('[data-qualities-input]')?.value.trim() || ''
    }));
    const catalog = new Map(
      getEntityCatalog(data).map((item) => [normalizeEntityName(item.nome), item])
    );
    linhas.forEach(({ nomeEntidade, qualidadesLinhas }) => {
      const key = normalizeEntityName(nomeEntidade);
      if (!key) return;
      const previous = catalog.get(key);
      catalog.set(key, {
        nome: nomeEntidade,
        qualidadesLinhas: qualidadesLinhas || previous?.qualidadesLinhas || ''
      });
    });
    const ficha = {
      dataJogoBuzios: container.querySelector('#band-game-date')?.value || '',
      linhas,
      observacoes: container.querySelector('#band-observations')?.value.trim() || '',
      catalogoEntidades: [...catalog.values()]
    };

    saveButton.disabled = true;
    try {
      const result = await supabaseService.saveMediumBandSheet(target.id, ficha);
      if (!result.ok) {
        showToast(`Não foi possível salvar a ficha: ${result.error}`);
        return;
      }
      router.render();
      showToast(
        result.localOnlyWarning
          ? 'Ficha salva neste dispositivo; não foi sincronizada com o Supabase.'
          : 'Ficha da Banda Mediúnica salva no perfil do médium.'
      );
    } catch (error) {
      showToast(`Erro ao salvar a ficha: ${error.message || 'Tente novamente.'}`);
    } finally {
      saveButton.disabled = false;
    }
  });
}
