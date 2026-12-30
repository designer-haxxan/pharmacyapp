// Medicine import from Excel / CSV templates with error handling and clear feature
import { t } from '../core/i18n.js';
import * as UI from '../core/ui.js';
import * as idb from '../db/idb.js';

export default { render };

async function render(el, { params }) {
  try {
    if (!el) {
      UI.toast('Invalid element', 'danger');
      return;
    }

    // Get total products count
    const allProducts = await idb.allRecords('products');
    const totalCount = allProducts.length;

    el.innerHTML = `
      <div class="page-wrapper">
        <h2 class="page-title">${t('Import medicines')}</h2>

        <div class="card">
          <div class="card-body">
            <h5>${t('From Excel file')}</h5>
            <p class="text-body-secondary small">${t('Upload an Excel file with columns: Medicine Name, Strength, Form, Generic Name, Company, Class, Pack Size, Storage')}</p>
            <div class="mb-3">
              <input type="file" id="excel-file" class="form-control" accept=".xlsx,.xls,.csv" />
              <small class="text-body-secondary">${t('Supported: .xlsx, .xls, .csv')}</small>
            </div>
            <button class="btn btn-primary btn-import-excel" id="btn-import-excel">${t('Import from Excel')}</button>
          </div>
        </div>

        <div class="card mt-3">
          <div class="card-body">
            <h5>${t('Download template')}</h5>
            <p class="text-body-secondary small">${t('Download a blank template to fill in with your medicines')}</p>
            <button class="btn btn-outline-secondary" id="btn-download-template">${t('Download Excel template')}</button>
          </div>
        </div>

        <div class="card mt-3">
          <div class="card-body">
            <h5>${t('Import status')}</h5>
            <div id="import-status" class="text-body-secondary small">${t('Ready')}</div>
          </div>
        </div>

        <div class="card mt-3 border-warning">
          <div class="card-body">
            <h5 class="text-warning">${t('Danger Zone')}</h5>
            <p class="text-body-secondary small">${t('Total medicines in system')}: <strong>${totalCount}</strong></p>
            <button class="btn btn-danger btn-sm" id="btn-clear-all" ${totalCount === 0 ? 'disabled' : ''}>
              <i class="bi bi-trash"></i> ${t('Clear all products')}
            </button>
            <small class="text-danger d-block mt-2">${t('This will delete all medicines. This action cannot be undone.')}</small>
          </div>
        </div>
      </div>
    `;

    el.querySelector('#btn-download-template')?.addEventListener('click', downloadTemplate);
    el.querySelector('#btn-import-excel')?.addEventListener('click', importExcel);
    el.querySelector('#btn-clear-all')?.addEventListener('click', clearAllProducts);
  } catch (e) {
    console.error('Error in import render:', e);
    UI.toast(`${t('Error')}: ${e.message}`, 'danger');
  }
}

function downloadTemplate() {
  const csv = 'Medicine Name,Strength,Form,Generic Name,Company,Class,Pack Size,Storage\n' +
    'Panadol,500mg,Tablet,Paracetamol,GSK,otc,10,\n' +
    'Augmentin,625mg,Tablet,Amoxicillin + Clavulanic acid,GSK,rx,6,\n' +
    'Risek,20mg,Capsule,Omeprazole,Getz Pharma,rx,14,\n';

  const link = document.createElement('a');
  link.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
  link.download = 'medicine_template.csv';
  link.click();

  UI.toast(t('Template downloaded'), 'success');
}

async function importExcel() {
  const fileInput = document.getElementById('excel-file');
  const file = fileInput?.files?.[0];
  if (!file) { UI.toast(t('Select a file first'), 'warning'); return; }

  const statusEl = document.getElementById('import-status');
  if (statusEl) statusEl.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>${t('Importing...')}`;

  try {
    const text = await file.text();
    if (!text.trim()) { throw new Error(t('File is empty')); }

    const lines = text.trim().split('\n').slice(1); // skip header
    const rows = lines.map((line, idx) => {
      const parts = line.split(',').map(s => s.trim().replace(/^"|"$/g, ''));
      if (!parts[0]) return null; // skip empty rows
      return {
        name: parts[0],
        strength: parts[1] || '',
        form: parts[2] || 'Tablet',
        generic: parts[3] || '',
        company: parts[4] || '',
        cls: parts[5] || 'general',
        pack: parseInt(parts[6]) || 1,
        storage: parts[7] || ''
      };
    }).filter(r => r);

    if (!rows.length) {
      if (statusEl) statusEl.innerHTML = `✗ ${t('No medicines to import')}`;
      UI.toast(t('No medicines to import'), 'warning');
      return;
    }

    // Import medicines
    let added = 0, skipped = 0;
    for (const row of rows) {
      try {
        const products = await idb.allRecords('products');
        const exists = products.some(p => p.name === row.name && p.strength === row.strength);

        if (!exists) {
          const id = row.name.toLowerCase().replace(/\s+/g, '-') + '-' + Date.now();
          await idb.saveRecord('products', {
            id,
            name: row.name,
            strength: row.strength,
            form: row.form,
            generic: row.generic,
            company: row.company,
            drugClass: row.cls,
            packSize: row.pack,
            storage: row.storage || 'room',
            active: 1,
            trackStock: true,
            stock: 0,
            mrp: 0
          });
          added++;
        } else {
          skipped++;
        }
      } catch (e) {
        console.error('Error importing medicine', row, e);
      }
    }

    if (statusEl) statusEl.innerHTML = `✓ ${added} ${t('added')}, ${skipped} ${t('already existed')}`;
    UI.toast(`${added} ${t('medicines imported')}`, 'success', 4000);
    setTimeout(() => { fileInput.value = ''; location.reload(); }, 1000);
  } catch (e) {
    if (statusEl) statusEl.innerHTML = `✗ ${e.message}`;
    UI.toast(t('Import failed') + ': ' + e.message, 'danger');
  }
}

async function clearAllProducts() {
  if (!confirm(`${t('Delete ALL medicines?')} ${t('This cannot be undone.')}!`)) return;
  if (!confirm(`${t('Are you absolutely sure?')} ${t('All imported medicines will be deleted.')}`)) return;

  try {
    const products = await idb.allRecords('products');
    for (const p of products) {
      await idb.deleteRecord('products', p.id);
    }

    UI.toast(`${products.length} ${t('medicines deleted')}`, 'success');
    setTimeout(() => location.reload(), 500);
  } catch (e) {
    UI.toast(t('Error deleting products') + ': ' + e.message, 'danger');
  }
}
