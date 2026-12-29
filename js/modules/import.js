// Medicine import from Excel / CSV templates
import { t } from '../core/i18n.js';
import * as UI from '../core/ui.js';
import * as Posting from '../services/posting.js';

const $ = window.jQuery;

export default { render };

async function render(el, { params }) {
  const $el = $(el);
  $el.html(`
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
    </div>
  `);

  $el.on('click', '#btn-download-template', downloadTemplate);
  $el.on('click', '#btn-import-excel', importExcel);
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
  const $file = $('#excel-file');
  const file = $file[0].files[0];
  if (!file) { UI.toast(t('Select a file first'), 'warning'); return; }

  const $status = $('#import-status');
  $status.html(`<span class="spinner-border spinner-border-sm me-2"></span>${t('Importing...')}`);

  try {
    const text = await file.text();
    const lines = text.trim().split('\n').slice(1); // skip header
    const rows = lines.map(line => {
      const parts = line.split(',').map(s => s.trim().replace(/^"|"$/g, ''));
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
    }).filter(r => r.name);

    if (!rows.length) { UI.toast(t('No medicines to import'), 'warning'); return; }

    // Batch import using bulkAddProducts
    const bulkRows = rows.map(r => [r.name, r.strength, r.form, r.generic, r.company, r.cls, r.pack, r.storage]);
    const result = await Posting.bulkAddProducts(bulkRows);

    $status.html(`✓ ${result.added || 0} ${t('added')}, ${result.skipped || 0} ${t('already existed')}`);
    UI.toast(`${result.added || 0} ${t('medicines imported')}`, 'success', 4000);
    setTimeout(() => $file.val(''), 500);
  } catch (e) {
    $status.html(`✗ ${e.message}`);
    UI.toast(t('Import failed') + ': ' + e.message, 'danger');
  }
}
