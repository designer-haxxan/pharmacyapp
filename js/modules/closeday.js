// Close day: finalize sales, lock transactions, generate day summary
import * as idb from '../db/idb.js';
import * as UI from '../core/ui.js';
import { t } from '../core/i18n.js';
import { today, fmtNum } from '../core/utils.js';
import * as Auth from '../services/auth.js';

export default { render };

async function render(el, { params }) {
  const $ = window.jQuery;
  if (!$) { UI.toast('jQuery not loaded', 'danger'); return; }

  // Handle both DOM element and jQuery object
  const $el = el && el.jquery ? el : $(el);
  if (!$el || !$el.html) {
    console.error('Invalid element for closeday.render', el, $el);
    UI.toast('Error loading close day', 'danger');
    return;
  }

  $el.html(`
    <div class="page-wrapper">
      <h2 class="page-title">${t('Close Day')}</h2>

      <div id="closeday-content"></div>
    </div>
  `);

  const $content = $el.find('#closeday-content');

  // Check if day is already closed
  const store = await idb.db.getTransaction().objectStore('config');
  const dayClosedKey = `dayClosedOn-${today()}`;
  const dayClosedRecord = await new Promise((resolve, reject) => {
    const req = store.get(dayClosedKey);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  if (dayClosedRecord) {
    $content.html(`
      <div class="alert alert-success" role="alert">
        <i class="bi bi-check-circle me-2"></i>
        ${t('Day already closed at')} ${dayClosedRecord.value}
      </div>
      <button class="btn btn-secondary" id="btn-reopen-day">${t('Reopen Day')}</button>
    `);
    $el.on('click', '#btn-reopen-day', reopenDay);
    return;
  }

  // Get day summary
  const sales = await idb.allRecords('sales');
  const daySales = sales.filter(s => s.date === today());

  const totalSales = daySales.reduce((sum, s) => sum + (s.total || 0), 0);
  const saleCount = daySales.length;
  const cashSales = daySales.filter(s => s.paymentMethod === 'cash').length;
  const cardSales = daySales.filter(s => s.paymentMethod === 'card').length;

  $content.html(`
    <div class="card mb-3">
      <div class="card-body">
        <h5 class="card-title">${t('Day Summary')} - ${today()}</h5>
        <div class="row">
          <div class="col-md-6">
            <p><strong>${t('Total Sales')}:</strong> Rs ${fmtNum(totalSales)}</p>
            <p><strong>${t('Invoices')}:</strong> ${saleCount}</p>
          </div>
          <div class="col-md-6">
            <p><strong>${t('Cash')}:</strong> ${cashSales} ${t('invoices')}</p>
            <p><strong>${t('Card')}:</strong> ${cardSales} ${t('invoices')}</p>
          </div>
        </div>
      </div>
    </div>

    <div class="card mb-3">
      <div class="card-body">
        <h5 class="card-title">${t('Close This Day')}</h5>
        <p class="text-body-secondary">${t('After closing, no new sales can be recorded for today. You can reopen if needed.')}</p>

        <div class="mb-3">
          <label class="form-label">${t('Close Time')}</label>
          <input type="time" id="close-time" class="form-control" value="${new Date().toTimeString().slice(0, 5)}">
        </div>

        <div class="mb-3">
          <label class="form-label">${t('Notes')}</label>
          <textarea id="close-notes" class="form-control" rows="3" placeholder="${t('Any closing remarks or discrepancies...')}"></textarea>
        </div>

        <button class="btn btn-primary btn-lg w-100" id="btn-close-day">
          <i class="bi bi-lock"></i> ${t('Close Day')}
        </button>
      </div>
    </div>
  `);

  $el.on('click', '#btn-close-day', closeDay);
}

async function closeDay() {
  const closeTime = document.getElementById('close-time')?.value || new Date().toTimeString().slice(0, 5);
  const notes = document.getElementById('close-notes')?.value || '';

  if (!confirm(`${t('Close the day at')} ${closeTime}?`)) return;

  try {
    const store = await idb.db.getTransaction().objectStore('config');
    const dayClosedKey = `dayClosedOn-${today()}`;
    const record = {
      key: dayClosedKey,
      value: closeTime,
      notes,
      timestamp: new Date().toISOString()
    };

    await new Promise((resolve, reject) => {
      const req = store.put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });

    UI.toast(`${t('Day closed at')} ${closeTime}`, 'success', 3000);
    location.reload();
  } catch (e) {
    UI.toast(`${t('Error closing day')}: ${e.message}`, 'danger');
  }
}

async function reopenDay() {
  if (!confirm(`${t('Reopen today for more sales?')}`)) return;

  try {
    const store = await idb.db.getTransaction().objectStore('config');
    const dayClosedKey = `dayClosedOn-${today()}`;

    await new Promise((resolve, reject) => {
      const req = store.delete(dayClosedKey);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });

    UI.toast(`${t('Day reopened')}`, 'success');
    location.reload();
  } catch (e) {
    UI.toast(`${t('Error reopening day')}: ${e.message}`, 'danger');
  }
}
