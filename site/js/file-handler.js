/**
 * File Handler — paste, upload, drag-drop, and sample loading for the diff viewer
 */

/**
 * Initialize all file handling on the diff viewer page.
 * @param {HTMLTextAreaElement} beforeEl
 * @param {HTMLTextAreaElement} afterEl
 */
export function initFileHandler(beforeEl, afterEl) {
  // File upload buttons
  document.querySelectorAll('[data-upload]').forEach(btn => {
    const side = btn.dataset.upload;
    const target = side === 'before' ? beforeEl : afterEl;
    const fileInput = side === 'before'
      ? document.getElementById('file-before')
      : document.getElementById('file-after');

    btn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) readFile(file, target);
    });
  });

  // Drag-and-drop on textareas
  [beforeEl, afterEl].forEach(textarea => {
    textarea.addEventListener('dragover', (e) => {
      e.preventDefault();
      textarea.classList.add('drag-over');
    });

    textarea.addEventListener('dragleave', () => {
      textarea.classList.remove('drag-over');
    });

    textarea.addEventListener('drop', (e) => {
      e.preventDefault();
      textarea.classList.remove('drag-over');
      const file = e.dataTransfer.files[0];
      if (file) readFile(file, textarea);
    });
  });

  // Load sample button
  const sampleBtn = document.getElementById('btn-load-sample');
  if (sampleBtn) {
    sampleBtn.addEventListener('click', () => loadSamples(beforeEl, afterEl));
  }

  // Clear button
  const clearBtn = document.getElementById('btn-clear');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      beforeEl.value = '';
      afterEl.value = '';
      document.getElementById('diff-results').hidden = true;
      document.getElementById('diff-errors').hidden = true;
      document.getElementById('btn-copy-md').disabled = true;
    });
  }

  // Swap button
  const swapBtn = document.getElementById('btn-swap');
  if (swapBtn) {
    swapBtn.addEventListener('click', () => {
      const temp = beforeEl.value;
      beforeEl.value = afterEl.value;
      afterEl.value = temp;
    });
  }
}

/**
 * Read a file and set its contents into a textarea.
 */
function readFile(file, textarea) {
  const reader = new FileReader();
  reader.onload = (e) => {
    textarea.value = e.target.result;
  };
  reader.readAsText(file);
}

/**
 * Load sample TMDL files into the textareas.
 */
async function loadSamples(beforeEl, afterEl) {
  try {
    const basePath = getBasePath();
    const [v1, v2] = await Promise.all([
      fetch(`${basePath}samples/sales-v1.tmdl`).then(r => r.text()),
      fetch(`${basePath}samples/sales-v2.tmdl`).then(r => r.text()),
    ]);
    beforeEl.value = v1;
    afterEl.value = v2;
  } catch (err) {
    // Fallback: use inline samples if fetch fails (e.g., file:// protocol)
    beforeEl.value = FALLBACK_V1;
    afterEl.value = FALLBACK_V2;
  }
}

/**
 * Determine the base path for fetching samples relative to the diff page.
 */
function getBasePath() {
  const path = window.location.pathname;
  if (path.includes('/diff/')) {
    return '../';
  }
  return '';
}

// Inline fallback samples for file:// protocol
const FALLBACK_V1 = `table Sales
\tlineageTag: sales-001

\tmeasure 'Total Revenue' = SUM(Sales[Amount])
\t\tformatString: $#,##0.00
\t\tdescription: "Sum of all sales amounts"

\tcolumn Amount
\t\tdataType: decimal
\t\tsourceColumn: Amount

\tcolumn ProductID
\t\tdataType: int64
\t\tsourceColumn: ProductID`;

const FALLBACK_V2 = `table Sales
\tlineageTag: sales-001

\tmeasure 'Total Revenue' =
\t\tVAR BaseAmount = SUM(Sales[Amount])
\t\tVAR Discount = SUM(Sales[DiscountAmount])
\t\tRETURN
\t\t\tBaseAmount - Discount
\t\tformatString: $#,##0.00
\t\tdescription: "Net revenue after discounts"

\tmeasure 'Average Order Value' = DIVIDE([Total Revenue], COUNTROWS(Sales), BLANK())
\t\tformatString: $#,##0.00

\tcolumn Amount
\t\tdataType: decimal
\t\tsourceColumn: Amount

\tcolumn DiscountAmount
\t\tdataType: decimal
\t\tsourceColumn: DiscountAmount

\tcolumn ProductID
\t\tdataType: int64
\t\tsourceColumn: ProductID`;
