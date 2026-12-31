// Close day: finalize sales, lock transactions, generate day summary
import * as idb from '../db/idb.js';
import * as UI from '../core/ui.js';
import { t } from '../core/i18n.js';
import { today, fmtNum } from '../core/utils.js';

export default { render };

async function render(el, { params }) {
  try {
    if (!el) return;

    // Simple HTML structure setup
    el.innerHTML = `
      <div class="page-wrapper">
        <h2 class="page-title">Close Day</h2>
        <div id="closeday-content"></div>
      </div>
    `;

    const contentDiv = el.querySelector('#closeday-content');
    if (!contentDiv) return;

    // Check if day is already closed
    let dayClosedRecord = null;
    try {
      const trans = await idb.db.getTransaction();
      const store = trans.objectStore('config');
      const dayClosedKey = `dayClosedOn-${today()}`;

      dayClosedRecord = await new Promise((resolve, reject) => {
        const req = store.get(dayClosedKey);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } catch (dbErr) {
      console.error('DB Error:', dbErr);
    }

    if (dayClosedRecord) {
      contentDiv.innerHTML = `
        <div class="alert alert-success">
          <i class="bi bi-check-circle me-2"></i>
          Day already closed at ${dayClosedRecord.value}
        </div>
        <button class="btn btn-secondary" onclick="window.closeday_reopen()">Reopen Day</button>
      `;
      return;
    }

    // Get day summary
    let totalSales = 0, saleCount = 0, cashSales = 0, cardSales = 0;

    try {
      const sales = await idb.allRecords('sales');
      const daySales = sales.filter(s => s.date === today());

      totalSales = daySales.reduce((sum, s) => sum + (s.total || 0), 0);
      saleCount = daySales.length;
      cashSales = daySales.filter(s => s.paymentMethod === 'cash').length;
      cardSales = daySales.filter(s => s.paymentMethod === 'card').length;
    } catch (err) {
      console.error('Sales error:', err);
    }

    const now = new Date();
    const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');

    contentDiv.innerHTML = `
      <div class="card mb-3">
        <div class="card-body">
          <h5 class="card-title">Day Summary - ${today()}</h5>
          <div class="row">
            <div class="col-md-6">
              <p><strong>Total Sales:</strong> Rs ${fmtNum(totalSales)}</p>
              <p><strong>Invoices:</strong> ${saleCount}</p>
            </div>
            <div class="col-md-6">
              <p><strong>Cash:</strong> ${cashSales} invoices</p>
              <p><strong>Card:</strong> ${cardSales} invoices</p>
            </div>
          </div>
        </div>
      </div>

      <div class="card mb-3">
        <div class="card-body">
          <h5 class="card-title">Close This Day</h5>
          <p class="text-body-secondary">After closing, no new sales can be recorded for today. You can reopen if needed.</p>

          <div class="mb-3">
            <label class="form-label">Close Time</label>
            <input type="time" id="close-time" class="form-control" value="${timeStr}">
          </div>

          <div class="mb-3">
            <label class="form-label">Notes</label>
            <textarea id="close-notes" class="form-control" rows="3" placeholder="Any closing remarks..."></textarea>
          </div>

          <button class="btn btn-primary btn-lg w-100" onclick="window.closeday_close()">
            <i class="bi bi-lock"></i> Close Day
          </button>
        </div>
      </div>
    `;

  } catch (err) {
    console.error('Close day render error:', err);
    el.innerHTML = `<div class="alert alert-danger">Error: ${err.message}</div>`;
  }
}

// Global functions for button clicks
window.closeday_close = async function() {
  const closeTime = document.getElementById('close-time')?.value || '00:00';
  const notes = document.getElementById('close-notes')?.value || '';

  if (!confirm(`Close the day at ${closeTime}?`)) return;

  try {
    const trans = await idb.db.getTransaction();
    const store = trans.objectStore('config');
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

    UI.toast(`Day closed at ${closeTime}`, 'success');
    setTimeout(() => location.reload(), 500);
  } catch (e) {
    UI.toast(`Error: ${e.message}`, 'danger');
    console.error(e);
  }
};

window.closeday_reopen = async function() {
  if (!confirm('Reopen today for more sales?')) return;

  try {
    const trans = await idb.db.getTransaction();
    const store = trans.objectStore('config');
    const dayClosedKey = `dayClosedOn-${today()}`;

    await new Promise((resolve, reject) => {
      const req = store.delete(dayClosedKey);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });

    UI.toast('Day reopened', 'success');
    setTimeout(() => location.reload(), 500);
  } catch (e) {
    UI.toast(`Error: ${e.message}`, 'danger');
    console.error(e);
  }
};
