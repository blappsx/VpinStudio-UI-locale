import { getDofToys, testDofToy } from './api.js';
import { t } from './i18n.js';
import { ensureWheelForGame } from './media.js';
import { openModal } from './modal.js';
import { state } from './state.js';
import { esc } from './utils.js';

let testInProgress = false;

export async function openDofTester(gameId, gameName) {
  const { modal, modalTitle, modalBody } = state.dom;
  const wheel = modal.querySelector('#modal-wheel');
  const card = modal.querySelector('.modal-card');
  wheel.style.display = 'none';
  card.style.removeProperty('--modal-bg');
  modalTitle.textContent = gameName ? `${t('dofTest')} · ${gameName}` : t('dofTest');
  modalBody.onclick = null;
  modalBody.innerHTML = `<div class="kmuted">${t('dofLoading')}</div>`;
  const isCurrent = openModal();

  ensureWheelForGame(gameId).then(info => {
    if (!isCurrent() || !info?.url) return;
    wheel.src = info.url;
    wheel.style.display = 'block';
    card.style.setProperty('--modal-bg', `url("${info.url}")`);
  }).catch(() => {});

  try {
    const summary = await getDofToys(gameId);
    if (!isCurrent()) return;
    if (summary.error) throw new Error(summary.error);

    const { toys, dofMapped } = summary;
    if (!toys.length) {
      modalBody.innerHTML = `<div class="kmuted">${t('dofEmpty')}</div>`;
      return;
    }

    if (!dofMapped) {
      modalBody.innerHTML = `
        <p class="kmuted">${t('dofUnmapped')}</p>
        <div class="kchips">${toys.map(toy => `<span class="kchip">${esc(toy.name)}</span>`).join('')}</div>
      `;
      return;
    }

    modalBody.innerHTML = `
      <label class="dof-duration">
        ${t('dofDuration')}
        <input type="number" min="10" max="2000" step="1" value="200" required>
      </label>
      <div class="dof-status" role="status"></div>
      <ul class="dof-toys">
        ${toys.map((toy, index) => `
          <li class="dof-toy">
            <div>
              <strong>${esc(toy.name)}</strong>
              ${toy.alsoTriggered?.length ? `<div class="kmuted">${t('dofAlso')}: ${esc(toy.alsoTriggered.join(', '))}</div>` : ''}
            </div>
            ${toy.event ? `
              <code class="kchip">${esc(toy.event)}</code>
              <button type="button" class="btn-secondary" data-dof-index="${index}" aria-label="${t('dofRun')} ${esc(toy.name)}">${t('dofRun')}</button>
            ` : ''}
          </li>
        `).join('')}
      </ul>
    `;

    const duration = modalBody.querySelector('input');
    const status = modalBody.querySelector('.dof-status');
    const buttons = modalBody.querySelectorAll('button[data-dof-index]');
    modalBody.onclick = async event => {
      const button = event.target.closest('button[data-dof-index]');
      if (!button || !isCurrent() || !duration.reportValidity()) return;
      if (testInProgress) {
        status.textContent = t('dofRunning');
        return;
      }

      const toy = toys[Number(button.dataset.dofIndex)];
      const durationMs = duration.valueAsNumber;
      testInProgress = true;
      buttons.forEach(control => { control.disabled = true; });
      status.className = 'dof-status';
      status.textContent = `${t('dofRunning')} ${toy.name}`;
      try {
        const result = await testDofToy(gameId, toy.name, durationMs);
        if (result.status !== 'OK') throw new Error(result.message || t('dofError'));
        status.classList.add('ok');
        status.textContent = `${t('dofDone')} · ${toy.name}`;
      } catch (error) {
        status.classList.add('err');
        status.textContent = `${t('dofError')} · ${error.message}`;
      } finally {
        testInProgress = false;
        buttons.forEach(control => { control.disabled = false; });
      }
    };
  } catch (error) {
    if (isCurrent()) {
      modalBody.innerHTML = `<div class="err">${t('dofError')} · ${esc(error.message)}</div>`;
    }
  }
}
