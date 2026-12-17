/*
  Excel export / import of cities (Şehirler), for bulk-adding or bulk-editing
  many city pages at once. One sheet "Şehirler": basic text fields per language,
  address, order, status. Products and sections (per-city featured products,
  extra titled sections) stay panel-only — too structured for flat rows — and
  are preserved as-is when a row updates an existing city.
  Libraries are loaded only when the buttons are used.
*/

const COLUMNS = [
  ['Şehir Adı (TR)', 24],
  ['Türkçe Adres', 20],
  ['Açıklama (TR)', 50],
  ['SEO Başlığı (TR)', 28],
  ['SEO Açıklaması (TR)', 40],
  ['Şehir Adı (EN)', 24],
  ['Açıklama (EN)', 50],
  ['SEO Başlığı (EN)', 28],
  ['SEO Açıklaması (EN)', 40],
  ['Şehir Adı (AR)', 24],
  ['Açıklama (AR)', 50],
  ['SEO Başlığı (AR)', 28],
  ['SEO Açıklaması (AR)', 40],
  ['Sıra', 8],
  ['Yayında', 10],
  ["Footer'da Göster", 14],
];

const FIELDS = [
  'titleTr', 'slugTr', 'descriptionTr', 'seoTitleTr', 'seoDescriptionTr',
  'titleEn', 'descriptionEn', 'seoTitleEn', 'seoDescriptionEn',
  'titleAr', 'descriptionAr', 'seoTitleAr', 'seoDescriptionAr',
  'order', 'published', 'footerFeatured',
];

const normalise = (text) => String(text ?? '').trim().toLocaleLowerCase('tr').replace(/\s+/g, ' ');
const cellValue = (value) => (value === null || value === undefined ? '' : String(value).trim());
const yesNo = (value) => (value ? 'Evet' : 'Hayır');
const isYes = (value) => normalise(value) === 'evet' || normalise(value) === 'evet.' || normalise(value) === '1' || normalise(value) === 'true';

function cityToRow(city) {
  const tr = city.i18n?.tr || {};
  const en = city.i18n?.en || {};
  const ar = city.i18n?.ar || {};
  return [
    tr.title || '',
    city.slugTr || '',
    tr.description || '',
    tr.seoTitle || '',
    tr.seoDescription || '',
    en.title || '',
    en.description || '',
    en.seoTitle || '',
    en.seoDescription || '',
    ar.title || '',
    ar.description || '',
    ar.seoTitle || '',
    ar.seoDescription || '',
    { value: Number(city.order) || 0, type: Number },
    yesNo(city.published),
    yesNo(city.footerFeatured),
  ];
}

const bold = (value) => ({ value, fontWeight: 'bold', backgroundColor: '#E2E7F2' });
const stamp = () => new Date().toISOString().slice(0, 10);

const HELP_ROWS = [
  [bold('Şehirler – Excel ile toplu ekleme/güncelleme')],
  ['1. Her satır bir şehir sayfasıdır. "Şehir Adı (TR)" zorunludur, diğer her şey isteğe bağlıdır.'],
  ['2. Panelde zaten var olan bir şehirle aynı "Türkçe Adres" (veya aynı "Şehir Adı (TR)") yazılan satır o şehri günceller; farklı bir ad/adres ise yeni şehir oluşturulur.'],
  ['3. Türkçe Adres boş bırakılırsa şehir adından otomatik oluşturulur.'],
  ['4. "Sıra": küçük sayı önce gösterilir. "Yayında" ve "Footer\'da Göster" sütunlarına yalnızca Evet veya Hayır yazın.'],
  ['5. Bu dosya; şehir sayfasındaki "Öne Çıkan Ürünler" ve "Sayfa Bölümleri" kartlarını içermez — bunlar her zaman panelden, şehrin düzenleme sayfasından eklenir.'],
  ["6. Hızlı yol: panelde bir şehri \"Kopyala\" ile aynı ürün/bölüm yapısıyla çoğaltıp yeni şehrin adını değiştirin; Excel'i yalnızca çok sayıda şehrin temel metnini toplu yazmak için kullanın."],
  ['7. Görsel bu dosyadan eklenemez; her şehrin görseli panelden yüklenir ve içe aktarmada korunur.'],
  ['8. Yeni oluşturulan şehirler "Gizli" (yayında değil) olarak eklenir; kontrol edip panelden yayına alın. Son olarak sol menüden "Yayınla"ya basın.'],
];

/* Boş şablon: başlık + 1 örnek satır (silinmesi gereken, açıkça işaretli) */
export async function exportCitiesTemplate() {
  const { default: writeExcelFile } = await import('write-excel-file/browser');

  const exampleRow = [
    'ÖRNEK – silip kendi satırlarınızı yazın: Mersin', '', 'Mersin ve çevresine hızlı teslimat yapıyoruz…', '', '',
    '', '', '', '', '', '', '', '', { value: 100, type: Number }, 'Hayır', 'Hayır',
  ].map((value, index) => (index === 0 ? { value, color: '#94A3B8', italic: true } : value));

  await writeExcelFile([
    {
      sheet: 'Şehirler',
      data: [COLUMNS.map(([label]) => bold(label)), exampleRow],
      columns: COLUMNS.map(([, width]) => ({ width })),
      stickyRowsCount: 1,
    },
    { sheet: 'Nasıl Kullanılır', data: HELP_ROWS, columns: [{ width: 110 }] },
  ]).toFile(`rma-sehirler-sablon-${stamp()}.xlsx`);
}

/* Dolu dışa aktarma: mevcut şehirler, düzenleyip geri yüklemek için */
export async function exportCities(cities) {
  const { default: writeExcelFile } = await import('write-excel-file/browser');

  await writeExcelFile([
    {
      sheet: 'Şehirler',
      data: [COLUMNS.map(([label]) => bold(label)), ...cities.map(cityToRow)],
      columns: COLUMNS.map(([, width]) => ({ width })),
      stickyRowsCount: 1,
    },
    { sheet: 'Nasıl Kullanılır', data: HELP_ROWS, columns: [{ width: 110 }] },
  ]).toFile(`rma-sehirler-${stamp()}.xlsx`);

  return cities.length;
}

const HEADER_FIELDS = new Map(COLUMNS.map(([label], index) => [normalise(label), FIELDS[index]]));

/* Reads the file and returns { plan, errors } – nothing is saved yet */
export async function readCitiesFile(file, cities) {
  const { default: readExcelFile } = await import('read-excel-file/browser');

  const sheets = await readExcelFile(file);
  const sheet = sheets.find((item) => normalise(item.sheet) === 'şehirler') || sheets[0];
  const [headerRow = [], ...dataRows] = sheet?.data || [];

  const fields = headerRow.map((cell) => HEADER_FIELDS.get(normalise(cell)) || null);
  const errors = [];

  if (!fields.includes('titleTr')) {
    return { plan: [], errors: ['İlk satırda "Şehir Adı (TR)" sütunu bulunamadı. Panelden indirilen şablonu veya dosyayı kullanın.'] };
  }

  const byTitle = new Map(cities.map((city) => [normalise(city.i18n?.tr?.title), city]));
  const bySlug = new Map(cities.filter((city) => city.slugTr).map((city) => [city.slugTr, city]));
  const seen = new Set();

  const plan = [];

  dataRows.forEach((cells, index) => {
    const record = {};
    fields.forEach((field, column) => { if (field) record[field] = cellValue(cells[column]); });

    const isExample = /^ÖRNEK/i.test(record.titleTr || '');
    if (isExample) return;
    if (!Object.values(record).some(Boolean)) return; // empty line

    if (!record.titleTr) {
      errors.push(`${index + 2}. satır: "Şehir Adı (TR)" boş, atlandı.`);
      return;
    }

    const existing = (record.slugTr && bySlug.get(normalise(record.slugTr))) || byTitle.get(normalise(record.titleTr));

    const key = existing?._id || normalise(record.titleTr);
    if (seen.has(key)) {
      errors.push(`${index + 2}. satır: "${record.titleTr}" dosyada tekrar ediyor, bu satır atlandı.`);
      return;
    }
    seen.add(key);

    const i18n = {
      tr: { title: record.titleTr, description: record.descriptionTr || '', seoTitle: record.seoTitleTr || '', seoDescription: record.seoDescriptionTr || '' },
      en: { title: record.titleEn || '', description: record.descriptionEn || '', seoTitle: record.seoTitleEn || '', seoDescription: record.seoDescriptionEn || '' },
      ar: { title: record.titleAr || '', description: record.descriptionAr || '', seoTitle: record.seoTitleAr || '', seoDescription: record.seoDescriptionAr || '' },
    };

    const order = record.order === '' || record.order === undefined ? (existing?.order ?? 100) : Number(record.order) || 0;
    const published = record.published === '' || record.published === undefined ? (existing ? existing.published : true) : isYes(record.published);
    const footerFeatured = record.footerFeatured === '' || record.footerFeatured === undefined ? Boolean(existing?.footerFeatured) : isYes(record.footerFeatured);
    const slugTr = record.slugTr || existing?.slugTr || '';

    const changed = existing && (
      JSON.stringify(existing.i18n?.tr) !== JSON.stringify(i18n.tr) ||
      JSON.stringify(existing.i18n?.en) !== JSON.stringify(i18n.en) ||
      JSON.stringify(existing.i18n?.ar) !== JSON.stringify(i18n.ar) ||
      existing.order !== order ||
      Boolean(existing.published) !== published ||
      Boolean(existing.footerFeatured) !== footerFeatured ||
      (slugTr && existing.slugTr !== slugTr)
    );

    plan.push({
      rowTitle: record.titleTr,
      existing,
      unchanged: Boolean(existing) && !changed,
      i18n,
      order,
      published,
      footerFeatured,
      slugTr,
    });
  });

  return { plan, errors };
}
