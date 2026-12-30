(() => {
  'use strict';

  /**
   * Phase 1 -> Phase 2 Upgrade Configuration
   * ----------------------------------------
   * Phase 1 (current static demo): loads `./data/demo.json`.
   * Phase 2 (Cloudflare Pages Functions + D1): change `DATA_URL` to `'/api/stock'`
   *   so each shop's custom domain fetches its own `shop_id` rows from D1
   *   with zero changes to the UI rendering layer below.
   */
  const CONFIG = {
    DATA_URL: './data/demo.json',
    PREVIEW_STORAGE_KEY: 'up_pharmacy_demo_override_v1',
    LANG_STORAGE_KEY: 'up_pharmacy_lang_v1',
    WHATSAPP_GENERAL_ENQUIRY:
      'Hello, I have a general enquiry regarding the pharmacy location.'
  };

  const I18N = {
    en: {
      pageTitleSuffix: 'Public Disclosure & Stock Portal',
      ribbonText:
        'Sample disclosure demo with illustrative stock data — built to match reported UP FSDA requirements.',
      ribbonTextPreview:
        'Viewing Live Admin Preview saved in this browser. Public visitors see the published stock file.',
      resetPreview: 'Reset to Sample',
      ribbonAdminLink: 'Open Admin Demo →',
      headerAdminLink: 'Admin Demo',
      btnCounterQrShort: 'Counter QR',
      lastUpdatedPrefix: 'Last Updated:',
      shopTagline: 'Standalone Retail Chemist & Druggist · Public Stock & Licence Disclosure',
      btnCall: 'Call Shop',
      btnWhatsapp: 'WhatsApp Enquiry',
      btnMaps: 'Google Maps',
      btnCounterQr: 'Counter QR',
      lblForm20: 'Form 20 (Retail)',
      lblForm21: 'Form 21 (Sch. C/C1)',
      lblLicenceHolder: 'Licence Holder',
      lblValidUpto: 'Valid Upto',
      lblPharmacistCard: 'Registered Pharmacist',
      lblPharmacistHeadHi: 'पंजीकृत फार्मासिस्ट',
      pharmacistRoleChip: 'Appointed Person-in-Charge',
      lblCouncilReg: 'UP Pharmacy Council Reg. No.',
      lblRegValidPrefix: 'Valid upto:',
      photoPlaceholderNote:
        "Sample portrait placeholder — replace with the pharmacist's consented headshot JPG (under 100 KB).",
      counterTitle: 'Public Disclosure QR — Separate from Payment / UPI QR',
      counterDesc:
        'Print only your permanent custom domain URL on laminated standees — never temporary .pages.dev preview links.',
      btnPreviewStandee: 'Preview / Print Standee',
      btnOpenAdmin: 'Open Admin Demo',
      btnPrintStandeeShort: 'Counter Standee QR',
      stockTitle: 'Medicine Stock Disclosure',
      stockSubtitle: 'Weekly updated availability · Informational only, not for online ordering',
      statTotal: 'Total Listed',
      statInStock: 'In Stock',
      statLowStock: 'Low Stock',
      statOutStock: 'Out of Stock',
      searchPlaceholder: 'Search by brand name, salt / generic, or manufacturer...',
      statusAll: 'All',
      statusInStock: 'In Stock',
      statusLowStock: 'Low Stock',
      statusOutStock: 'Out of Stock',
      sortNameAsc: 'Sort: Name (A–Z)',
      sortStatus: 'Sort: Stock Status',
      sortSaltAsc: 'Sort: Salt / Generic',
      resultsShowing: 'Showing {shown} of {total} medicines',
      emptyTitle: 'No matching medicines found',
      emptyDesc: 'Try clearing your search term or switching the stock status filter.',
      btnClearFilters: 'Clear Filters',
      compTitle2: 'Strictly Public Information Policy',
      policyItem1: 'No online ordering, checkout cart, or WhatsApp prescription orders.',
      policyItem2: 'No medicine product photos or disease-cure claims.',
      policyItem3: 'No discount ads or promotions for Schedule H, H1, or X drugs.',
      policyItem4: 'No patient names, prescriptions, invoices, or Aadhaar details exposed publicly.',
      footerDisclaimer:
        'Built to match reported UP FSDA disclosure requirements. Confirm final expectations with your District Drug Inspector.',
      dockCall: 'Call',
      dockWhatsapp: 'WhatsApp',
      dockMaps: 'Maps',
      dockQr: 'QR',
      modalTitle: 'Printable Counter Standee QR',
      standeeEyebrow: 'PUBLIC PHARMACY DISCLOSURE',
      standeeScanCta: 'Scan for Licence, Pharmacist & Stock List',
      standeeScanHi: 'लाइसेंस, फार्मासिस्ट और दवा स्टॉक सूची के लिए स्कैन करें',
      lblForm20Short: 'Form 20',
      lblForm21Short: 'Form 21',
      lblPharmacistShort: 'Registered Pharmacist',
      lblRegShort: 'UPPC Reg. No.',
      btnPrintStandee: 'Print Standee',
      btnCopyUrl: 'Copy Domain URL',
      btnClose: 'Close',
      toastCopied: 'Copied:',
      toastCopyFail: 'Could not copy automatically. Please copy manually.',
      toastResetPreview: 'Reset to sample stock data.',
      errTitle: 'Unable to load pharmacy stock data',
      errDesc:
        'If you opened index.html directly via file://, run a local static server (e.g., npx serve . or python -m http.server) so fetch() can load ./data/demo.json.',
      btnRetry: 'Retry',
      qrUnavailable: 'QR module unavailable',
      packPrefix: 'Pack:'
    },
    hi: {
      pageTitleSuffix: 'सार्वजनिक प्रकटीकरण एवं स्टॉक पोर्टल',
      ribbonText:
        'यह उदाहरण स्टॉक डेटा वाला सैंपल डेमो है — रिपोर्ट की गई UP FSDA आवश्यकताओं के अनुरूप निर्मित।',
      ribbonTextPreview:
        'आप इस ब्राउज़र में सहेजा गया लाइव एडमिन प्रीव्यू देख रहे हैं। सार्वजनिक विज़िटर्स को प्रकाशित स्टॉक फ़ाइल दिखती है।',
      resetPreview: 'सैंपल पर रीसेट करें',
      ribbonAdminLink: 'एडमिन डेमो खोलें →',
      headerAdminLink: 'एडमिन डेमो',
      btnCounterQrShort: 'काउंटर QR',
      lastUpdatedPrefix: 'अंतिम अपडेट:',
      shopTagline: 'स्वतंत्र खुदरा केमिस्ट एवं ड्रगिस्ट · सार्वजनिक स्टॉक व लाइसेंस विवरण',
      btnCall: 'कॉल करें',
      btnWhatsapp: 'व्हाट्सएप पूछताछ',
      btnMaps: 'गूगल मैप्स',
      btnCounterQr: 'काउंटर QR',
      lblForm20: 'फॉर्म 20 (रिटेल)',
      lblForm21: 'फॉर्म 21 (Sch. C/C1)',
      lblLicenceHolder: 'लाइसेंस धारक',
      lblValidUpto: 'वैधता तिथि',
      lblPharmacistCard: 'पंजीकृत फार्मासिस्ट',
      lblPharmacistHeadHi: 'UP Pharmacy Council',
      pharmacistRoleChip: 'नियुक्त प्रभारी व्यक्ति',
      lblCouncilReg: 'UP फार्मेसी काउंसिल पंजीकरण संख्या',
      lblRegValidPrefix: 'वैधता:',
      photoPlaceholderNote:
        'सैंपल फ़ोटो प्लेसहोल्डर — इसे फार्मासिस्ट की सहमति से ली गई JPG फ़ोटो (100 KB से कम) से बदलें।',
      counterTitle: 'सार्वजनिक प्रकटीकरण QR — भुगतान / UPI QR से अलग',
      counterDesc:
        'लैमिनेटेड स्टैंडी पर केवल अपना स्थायी कस्टम डोमेन URL प्रिंट करें — अस्थायी .pages.dev प्रीव्यू लिंक कभी न छापें।',
      btnPreviewStandee: 'स्टैंडी देखें / प्रिंट करें',
      btnOpenAdmin: 'एडमिन डेमो खोलें',
      btnPrintStandeeShort: 'काउंटर स्टैंडी QR',
      stockTitle: 'दवा स्टॉक प्रकटीकरण',
      stockSubtitle: 'साप्ताहिक अपडेट उपलब्धता · केवल जानकारी के लिए, ऑनलाइन ऑर्डरिंग के लिए नहीं',
      statTotal: 'कुल सूचीबद्ध',
      statInStock: 'उपलब्ध',
      statLowStock: 'कम स्टॉक',
      statOutStock: 'समाप्त',
      searchPlaceholder: 'ब्रांड नाम, साल्ट / जेनेरिक या कंपनी से खोजें...',
      statusAll: 'सभी',
      statusInStock: 'उपलब्ध',
      statusLowStock: 'कम स्टॉक',
      statusOutStock: 'समाप्त',
      sortNameAsc: 'क्रम: नाम (A–Z)',
      sortStatus: 'क्रम: स्टॉक स्थिति',
      sortSaltAsc: 'क्रम: साल्ट / जेनेरिक',
      resultsShowing: '{total} में से {shown} दवाएँ दिख रही हैं',
      emptyTitle: 'कोई मेल खाने वाली दवा नहीं मिली',
      emptyDesc: 'कृपया खोज शब्द बदलें या श्रेणी / स्टॉक फ़िल्टर हटाएँ।',
      btnClearFilters: 'फ़िल्टर हटाएँ',
      compTitle2: 'केवल सार्वजनिक जानकारी नीति',
      policyItem1: 'ऑनलाइन ऑर्डरिंग, कार्ट चेकआउट या व्हाट्सएप प्रिस्क्रिप्शन ऑर्डर नहीं।',
      policyItem2: 'दवा की फ़ोटो या किसी बीमारी के इलाज का दावा नहीं।',
      policyItem3: 'Schedule H, H1 या X दवाओं पर डिस्काउंट विज्ञापन या प्रचार नहीं।',
      policyItem4: 'मरीज़ के नाम, प्रिस्क्रिप्शन, बिल या आधार नंबर सार्वजनिक रूप से उपलब्ध नहीं।',
      footerDisclaimer:
        'रिपोर्ट की गई UP FSDA आवश्यकताओं के अनुरूप निर्मित। कृपया अपने जिला ड्रग इंस्पेक्टर से पुष्टि करें।',
      dockCall: 'कॉल',
      dockWhatsapp: 'व्हाट्सएप',
      dockMaps: 'मैप्स',
      dockQr: 'QR',
      modalTitle: 'प्रिंट करने योग्य काउंटर स्टैंडी QR',
      standeeEyebrow: 'सार्वजनिक फ़ार्मेसी प्रकटीकरण',
      standeeScanCta: 'Scan for Licence, Pharmacist & Stock List',
      standeeScanHi: 'लाइसेंस, फार्मासिस्ट और दवा स्टॉक सूची के लिए स्कैन करें',
      lblForm20Short: 'फॉर्म 20',
      lblForm21Short: 'फॉर्म 21',
      lblPharmacistShort: 'पंजीकृत फार्मासिस्ट',
      lblRegShort: 'UPPC पंजीकरण',
      btnPrintStandee: 'स्टैंडी प्रिंट करें',
      btnCopyUrl: 'डोमेन URL कॉपी करें',
      btnClose: 'बंद करें',
      toastCopied: 'कॉपी किया गया:',
      toastCopyFail: 'अपने आप कॉपी नहीं हो सका। कृपया मैन्युअल कॉपी करें।',
      toastResetPreview: 'सैंपल स्टॉक डेटा पर रीसेट किया गया।',
      errTitle: 'फ़ार्मेसी स्टॉक डेटा लोड नहीं हो सका',
      errDesc:
        'यदि आपने index.html को सीधे file:// से खोला है, तो कृपया लोकल स्टैटिक सर्वर चलाएँ (जैसे: npx serve . या python -m http.server)।',
      btnRetry: 'पुनः प्रयास करें',
      qrUnavailable: 'QR मॉड्यूल उपलब्ध नहीं',
      packPrefix: 'पैक:'
    }
  };

  const state = {
    lang: readSavedLang(),
    data: null,
    isLivePreview: false,
    search: '',
    status: 'all',
    sort: 'name-asc',
    lastTriggerEl: null
  };

  const dom = {};

  function readSavedLang() {
    try {
      return localStorage.getItem(CONFIG.LANG_STORAGE_KEY) === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  }

  function saveLang(lang) {
    try {
      localStorage.setItem(CONFIG.LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }

  function t(key) {
    const dict = I18N[state.lang] || I18N.en;
    return dict[key] !== undefined ? dict[key] : I18N.en[key] || key;
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function highlightText(text, query) {
    const raw = String(text ?? '');
    if (!query || !query.trim()) return escapeHtml(raw);
    const regex = new RegExp(`(${escapeRegExp(query.trim())})`, 'gi');
    return raw
      .split(regex)
      .map((part, idx) => (idx % 2 === 1 ? `<mark class="hl">${escapeHtml(part)}</mark>` : escapeHtml(part)))
      .join('');
  }

  function normalizeStatusKey(status) {
    const s = String(status || 'In Stock').trim().toLowerCase();
    if (s.includes('out') || s === 'unavailable' || s === '0') return 'out_of_stock';
    if (s.includes('low') || s.includes('limit')) return 'low_stock';
    return 'in_stock';
  }

  function statusRank(statusKey) {
    if (statusKey === 'in_stock') return 1;
    if (statusKey === 'low_stock') return 2;
    return 3;
  }

  function statusBadgeClass(statusKey) {
    if (statusKey === 'in_stock') return 'ok';
    if (statusKey === 'low_stock') return 'low';
    return 'out';
  }

  function getStatusLabel(statusKey) {
    if (statusKey === 'in_stock') return t('statusInStock');
    if (statusKey === 'low_stock') return t('statusLowStock');
    return t('statusOutStock');
  }

  function getScheduleChipClass(schedule) {
    const s = String(schedule || '').trim().toUpperCase();
    if (s === 'OTC') return 'otc';
    if (s === 'H1' || s === 'X') return 'sch-h1';
    if (s === 'H') return 'sch-h';
    return '';
  }

  function getScheduleLabel(schedule) {
    const s = String(schedule || '').trim();
    if (!s) return '';
    if (s.toUpperCase() === 'OTC') return 'OTC';
    if (/^sch/i.test(s)) return s;
    return `Sch. ${s}`;
  }

  function formatRupee(val) {
    if (val === null || val === undefined || val === '') return '—';
    const num = Number(val);
    if (Number.isNaN(num)) return escapeHtml(val);
    return `₹${num.toFixed(2)}`;
  }

  function getPermanentDomainUrl(shop) {
    const raw = String(shop?.domain || shop?.custom_domain || '').trim();
    if (!raw) return 'https://shribalajimedical.in';
    const cleaned = raw
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/, '')
      .trim();
    // Never encode temporary .pages.dev preview URLs on laminated standee QRs
    if (/\.pages\.dev$/i.test(cleaned)) {
      return 'https://shribalajimedical.in';
    }
    return `https://${cleaned}`;
  }

  function pickShopField(shop, enKey, hiKey, fallback = '—') {
    if (!shop) return fallback;
    if (state.lang === 'hi' && shop[hiKey]) return shop[hiKey];
    return shop[enKey] || shop[hiKey] || fallback;
  }

  function formatIsoToIstDisplay(isoStr) {
    if (!isoStr) return '';
    try {
      const d = new Date(isoStr);
      if (Number.isNaN(d.getTime())) return String(isoStr);
      const dateStr = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      }).format(d);
      const timeStr = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(d);
      return `${dateStr}, ${timeStr} IST`;
    } catch {
      return String(isoStr);
    }
  }

  function normalizeShop(rawShop) {
    const s = rawShop || {};
    const districtLabel = s.district
      ? s.state
        ? `${s.district}, ${s.state}`
        : s.district
      : 'Hasanpur, Amroha (UP)';

    return {
      shop_id: s.shop_id || 'shri-balaji-hasanpur',
      domain: s.domain || s.custom_domain || 'shribalajimedical.in',
      shop_name: s.shop_name || 'Shri Balaji Medical Store',
      shop_name_hi: s.shop_name_hi || 'श्री बालाजी मेडिकल स्टोर',
      district_label: districtLabel,
      tagline: s.tagline || '',
      tagline_hi: s.tagline_hi || '',
      address: s.address || '—',
      address_hi: s.address_hi || '',
      phone: s.phone || '+91 98370 00142',
      whatsapp: s.whatsapp || s.phone || '919837000142',
      maps_url: s.maps_url || 'https://maps.google.com/?q=Hasanpur+Amroha+Uttar+Pradesh',
      licence_holder: s.licence_holder || s.owner_name || '—',
      licence_holder_hi: s.licence_holder_hi || s.owner_name_hi || '',
      licence_no_20: s.licence_no_20 || s.licence_form20 || s.form_20 || s.licence_no || '—',
      licence_no_21: s.licence_no_21 || s.licence_form21 || s.form_21 || '—',
      licence_valid_upto: s.licence_valid_upto || s.valid_upto || '—',
      pharmacist_name: s.pharmacist_name || '—',
      pharmacist_name_hi: s.pharmacist_name_hi || '',
      pharmacist_qualification: s.pharmacist_qualification || s.pharmacist_qual || 'Registered Pharmacist',
      pharmacist_qualification_hi: s.pharmacist_qualification_hi || '',
      pharmacist_reg_no: s.pharmacist_reg_no || s.pharmacist_reg || '—',
      pharmacist_reg_valid: s.pharmacist_reg_valid || s.pharmacist_valid_upto || '—',
      pharmacist_photo: s.pharmacist_photo || './photos/pharmacist-avatar.svg',
      last_updated_display:
        s.last_updated_display || formatIsoToIstDisplay(s.last_updated) || formatIsoToIstDisplay(new Date().toISOString()),
      drug_inspector_office: s.drug_inspector_office || ''
    };
  }

  function normalizeMedicine(m, idx) {
    const statusKey = normalizeStatusKey(m.status || m.stock_status);
    return {
      id: m.id ?? idx + 1,
      medicine_name: m.medicine_name || m.name || m.brand || 'Unnamed Medicine',
      salt: m.salt || m.generic || '',
      pack: m.pack || m.pack_size || '',
      schedule: m.schedule || '',
      statusKey,
      manufacturer: m.manufacturer || m.company || '—',
      ptr: m.ptr ?? null,
      ptc: m.ptc ?? null
    };
  }

  function cacheDom() {
    const ids = [
      'ribbonText',
      'resetPreviewBtn',
      'headerShopName',
      'headerDistrict',
      'headerQrBtn',
      'heroUpdatedText',
      'stockUpdatedText',
      'shopName',
      'shopTagline',
      'shopAddress',
      'callBtn',
      'whatsappBtn',
      'mapsBtn',
      'openQrBtn',
      'licForm20',
      'licForm21',
      'licenceHolder',
      'licenceValidUpto',
      'pharmacistPhoto',
      'pharmacistName',
      'pharmacistQual',
      'pharmacistReg',
      'pharmacistRegValid',
      'qrMiniBox',
      'customDomainChip',
      'standeeBtn',
      'statTotal',
      'statInStock',
      'statLowStock',
      'statOutStock',
      'barOk',
      'barLow',
      'barOut',
      'searchInput',
      'searchClear',
      'searchKbdHint',
      'sortSelect',
      'resultsCount',
      'stockContainer',
      'footerShopName',
      'footerDomain',
      'footerQrBtn',
      'dockCall',
      'dockWhatsapp',
      'dockMaps',
      'dockQr',
      'qrModal',
      'closeQrModal',
      'cancelQrModalBtn',
      'printStandeeBtn',
      'copyStandeeUrlBtn',
      'standeeShopName',
      'standeeAddress',
      'qrStandeeBox',
      'standeeDomainUrl',
      'standeeForm20',
      'standeeForm21',
      'standeePharmacist',
      'standeeReg',
      'printStandeeRoot',
      'toastContainer'
    ];
    ids.forEach((id) => {
      dom[id] = document.getElementById(id);
    });
  }

  function showToast(message, tone = 'ok') {
    if (!dom.toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast ${tone}`;
    toast.textContent = message;
    dom.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 2400);
  }

  async function copyToClipboard(text, btnEl) {
    const val = String(text || '').trim();
    if (!val || val === '—') return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(val);
      } else {
        const ta = document.createElement('textarea');
        ta.value = val;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      if (btnEl) {
        btnEl.classList.add('copied');
        setTimeout(() => btnEl.classList.remove('copied'), 1200);
      }
      showToast(`${t('toastCopied')} ${val}`, 'ok');
    } catch {
      showToast(t('toastCopyFail'), 'warn');
    }
  }

  function renderQrInto(container, url, title) {
    if (!container) return;
    const qrApi = window.PharmacyQR;
    if (qrApi && typeof qrApi.renderSVG === 'function') {
      try {
        container.innerHTML = qrApi.renderSVG(url, {
          margin: 2,
          dark: '#0B1F1C',
          light: '#FFFFFF',
          title: title || 'Public Pharmacy Disclosure QR Code'
        });
        return;
      } catch (err) {
        console.warn('QR render error:', err);
      }
    }
    container.innerHTML = `<div style="font-size:11px;color:#657C77;text-align:center;">${escapeHtml(
      t('qrUnavailable')
    )}</div>`;
  }

  function applyStaticI18n() {
    document.documentElement.lang = state.lang === 'hi' ? 'hi' : 'en';

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });

    if (dom.searchInput) dom.searchInput.placeholder = t('searchPlaceholder');

    document.querySelectorAll('.lang-switch button').forEach((btn) => {
      const active = btn.getAttribute('data-lang') === state.lang;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    if (dom.ribbonText && dom.resetPreviewBtn) {
      if (state.isLivePreview) {
        dom.ribbonText.textContent = t('ribbonTextPreview');
        dom.resetPreviewBtn.classList.remove('hidden');
      } else {
        dom.ribbonText.textContent = t('ribbonText');
        dom.resetPreviewBtn.classList.add('hidden');
      }
    }
  }

  function renderShopAndPharmacist() {
    if (!state.data) return;
    const shop = state.data.shop;
    const shopDisplayName = pickShopField(shop, 'shop_name', 'shop_name_hi');
    const addressDisplay = pickShopField(shop, 'address', 'address_hi');
    const holderDisplay = pickShopField(shop, 'licence_holder', 'licence_holder_hi');
    const pharmacistDisplay = pickShopField(shop, 'pharmacist_name', 'pharmacist_name_hi');
    const qualDisplay = pickShopField(shop, 'pharmacist_qualification', 'pharmacist_qualification_hi');
    const customDomainUrl = getPermanentDomainUrl(shop);
    const updatedText = `${t('lastUpdatedPrefix')} ${shop.last_updated_display}`;

    document.title = `${shopDisplayName} — ${t('pageTitleSuffix')}`;

    if (dom.headerShopName) dom.headerShopName.textContent = shopDisplayName;
    if (dom.headerDistrict) dom.headerDistrict.textContent = shop.district_label;
    if (dom.shopName) dom.shopName.textContent = shopDisplayName;
    if (dom.shopTagline) {
      dom.shopTagline.textContent = pickShopField(shop, 'tagline', 'tagline_hi', '') || t('shopTagline');
    }
    if (dom.shopAddress) dom.shopAddress.textContent = addressDisplay;
    if (dom.heroUpdatedText) dom.heroUpdatedText.textContent = updatedText;
    if (dom.stockUpdatedText) dom.stockUpdatedText.textContent = updatedText;

    // Contact links — WhatsApp uses strictly neutral general-enquiry message
    const cleanPhone = String(shop.phone || '').replace(/[^\d+]/g, '');
    const waDigits = String(shop.whatsapp || shop.phone || '').replace(/\D/g, '');
    const waUrl = `https://wa.me/${waDigits}?text=${encodeURIComponent(CONFIG.WHATSAPP_GENERAL_ENQUIRY)}`;

    if (dom.callBtn) dom.callBtn.href = `tel:${cleanPhone}`;
    if (dom.dockCall) dom.dockCall.href = `tel:${cleanPhone}`;
    if (dom.whatsappBtn) dom.whatsappBtn.href = waUrl;
    if (dom.dockWhatsapp) dom.dockWhatsapp.href = waUrl;
    if (dom.mapsBtn) dom.mapsBtn.href = shop.maps_url;
    if (dom.dockMaps) dom.dockMaps.href = shop.maps_url;

    // Licence strip
    if (dom.licForm20) dom.licForm20.textContent = shop.licence_no_20;
    if (dom.licForm21) dom.licForm21.textContent = shop.licence_no_21;
    if (dom.licenceHolder) dom.licenceHolder.textContent = holderDisplay;
    if (dom.licenceValidUpto) dom.licenceValidUpto.textContent = shop.licence_valid_upto;

    // Pharmacist card
    if (dom.pharmacistPhoto) {
      dom.pharmacistPhoto.src = shop.pharmacist_photo || './photos/pharmacist-avatar.svg';
      dom.pharmacistPhoto.alt = `${pharmacistDisplay} — ${t('lblPharmacistCard')}`;
      dom.pharmacistPhoto.onerror = () => {
        dom.pharmacistPhoto.onerror = null;
        dom.pharmacistPhoto.src = './photos/pharmacist-avatar.svg';
      };
    }
    if (dom.pharmacistName) dom.pharmacistName.textContent = pharmacistDisplay;
    if (dom.pharmacistQual) dom.pharmacistQual.textContent = qualDisplay;
    if (dom.pharmacistReg) dom.pharmacistReg.textContent = shop.pharmacist_reg_no;
    if (dom.pharmacistRegValid) {
      dom.pharmacistRegValid.textContent = `${t('lblRegValidPrefix')} ${shop.pharmacist_reg_valid}`;
    }

    // Counter band & standee details
    if (dom.customDomainChip) dom.customDomainChip.textContent = customDomainUrl;
    if (dom.footerShopName) dom.footerShopName.textContent = shopDisplayName;
    if (dom.footerDomain) dom.footerDomain.textContent = customDomainUrl;

    if (dom.standeeShopName) dom.standeeShopName.textContent = shopDisplayName;
    if (dom.standeeAddress) dom.standeeAddress.textContent = addressDisplay;
    if (dom.standeeDomainUrl) dom.standeeDomainUrl.textContent = customDomainUrl;
    if (dom.standeeForm20) dom.standeeForm20.textContent = shop.licence_no_20;
    if (dom.standeeForm21) dom.standeeForm21.textContent = shop.licence_no_21;
    if (dom.standeePharmacist) dom.standeePharmacist.textContent = pharmacistDisplay;
    if (dom.standeeReg) dom.standeeReg.textContent = shop.pharmacist_reg_no;

    // Render QRs always encoding the permanent custom domain URL
    renderQrInto(dom.qrMiniBox, customDomainUrl, `Counter QR for ${shopDisplayName}`);
    renderQrInto(dom.qrStandeeBox, customDomainUrl, `Counter Standee QR for ${shopDisplayName}`);
    renderPrintStandee(shop, shopDisplayName, addressDisplay, pharmacistDisplay, customDomainUrl);
  }

  function renderPrintStandee(shop, shopDisplayName, addressDisplay, pharmacistDisplay, customDomainUrl) {
    if (!dom.printStandeeRoot) return;
    dom.printStandeeRoot.innerHTML = `
      <div class="standee-card">
        <div class="standee-header">
          <div class="standee-eyebrow">${escapeHtml(t('standeeEyebrow'))}</div>
          <h1 class="standee-shop-name">${escapeHtml(shopDisplayName)}</h1>
          <p class="standee-address">${escapeHtml(addressDisplay)}</p>
        </div>
        <div class="standee-body">
          <div class="standee-qr-frame" id="printQrTarget"></div>
          <p class="standee-scan-cta">${escapeHtml(t('standeeScanCta'))}</p>
          <p class="standee-scan-hi">${escapeHtml(t('standeeScanHi'))}</p>
          <div class="standee-domain">${escapeHtml(customDomainUrl)}</div>
          <div class="standee-warning">NOT FOR PAYMENT / UPI — यह भुगतान QR नहीं है</div>
          <div class="standee-meta-grid">
            <div class="standee-meta-cell">
              <strong>${escapeHtml(t('lblForm20Short'))}</strong>
              <span class="mono-num">${escapeHtml(shop.licence_no_20)}</span>
            </div>
            <div class="standee-meta-cell">
              <strong>${escapeHtml(t('lblForm21Short'))}</strong>
              <span class="mono-num">${escapeHtml(shop.licence_no_21)}</span>
            </div>
            <div class="standee-meta-cell">
              <strong>${escapeHtml(t('lblPharmacistShort'))}</strong>
              <span>${escapeHtml(pharmacistDisplay)}</span>
            </div>
            <div class="standee-meta-cell">
              <strong>${escapeHtml(t('lblRegShort'))}</strong>
              <span class="mono-num">${escapeHtml(shop.pharmacist_reg_no)}</span>
            </div>
          </div>
        </div>
      </div>
    `;
    const target = dom.printStandeeRoot.querySelector('#printQrTarget');
    renderQrInto(target, customDomainUrl, `Printable QR for ${shopDisplayName}`);
  }

  function renderStockSummary() {
    const meds = state.data?.medicines || [];
    const total = meds.length;
    let inStock = 0;
    let lowStock = 0;
    let outStock = 0;

    for (const m of meds) {
      if (m.statusKey === 'in_stock') inStock++;
      else if (m.statusKey === 'low_stock') lowStock++;
      else outStock++;
    }

    if (dom.statTotal) dom.statTotal.textContent = String(total);
    if (dom.statInStock) dom.statInStock.textContent = String(inStock);
    if (dom.statLowStock) dom.statLowStock.textContent = String(lowStock);
    if (dom.statOutStock) dom.statOutStock.textContent = String(outStock);

    const pctOk = total ? (inStock / total) * 100 : 0;
    const pctLow = total ? (lowStock / total) * 100 : 0;
    const pctOut = total ? (outStock / total) * 100 : 0;

    requestAnimationFrame(() => {
      if (dom.barOk) dom.barOk.style.width = `${pctOk.toFixed(1)}%`;
      if (dom.barLow) dom.barLow.style.width = `${pctLow.toFixed(1)}%`;
      if (dom.barOut) dom.barOut.style.width = `${pctOut.toFixed(1)}%`;
    });
  }

  function getFilteredMedicines() {
    const meds = state.data?.medicines || [];
    const q = state.search.trim().toLowerCase();

    const filtered = meds.filter((m) => {
      if (state.status !== 'all' && m.statusKey !== state.status) return false;
      if (!q) return true;
      return (
        m.medicine_name.toLowerCase().includes(q) ||
        m.salt.toLowerCase().includes(q) ||
        m.manufacturer.toLowerCase().includes(q)
      );
    });

    filtered.sort((a, b) => {
      if (state.sort === 'status') {
        const diff = statusRank(a.statusKey) - statusRank(b.statusKey);
        if (diff !== 0) return diff;
        return a.medicine_name.localeCompare(b.medicine_name);
      }
      if (state.sort === 'salt-asc') {
        const diff = (a.salt || 'zzz').localeCompare(b.salt || 'zzz');
        if (diff !== 0) return diff;
        return a.medicine_name.localeCompare(b.medicine_name);
      }
      return a.medicine_name.localeCompare(b.medicine_name);
    });

    return filtered;
  }

  function renderStockList() {
    if (!dom.stockContainer || !state.data) return;

    const total = state.data.medicines.length;
    const filtered = getFilteredMedicines();
    const q = state.search.trim();

    if (dom.resultsCount) {
      dom.resultsCount.textContent = t('resultsShowing')
        .replace('{shown}', String(filtered.length))
        .replace('{total}', String(total));
    }

    if (filtered.length === 0) {
      dom.stockContainer.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <circle cx="11" cy="11" r="7" />
              <line x1="16.65" y1="16.65" x2="21" y2="21" stroke-linecap="round" />
            </svg>
          </div>
          <h3>${escapeHtml(t('emptyTitle'))}</h3>
          <p>${escapeHtml(t('emptyDesc'))}</p>
          <button type="button" class="btn btn-secondary btn-sm" id="emptyClearBtn">
            ${escapeHtml(t('btnClearFilters'))}
          </button>
        </div>
      `;
      document.getElementById('emptyClearBtn')?.addEventListener('click', clearAllFilters);
      return;
    }

    const cardsHtml = filtered
      .map((m) => {
        const schLabel = getScheduleLabel(m.schedule);
        return `
        <article class="med-card">
          <div class="med-top">
            <div class="med-title-group">
              <h3 class="med-name">${highlightText(m.medicine_name, q)}</h3>
              <p class="med-salt">${highlightText(m.salt || '—', q)}</p>
              ${m.pack ? `<p class="med-pack">${escapeHtml(t('packPrefix'))} ${escapeHtml(m.pack)}</p>` : ''}
            </div>
            <span class="status-badge ${statusBadgeClass(m.statusKey)}">
              ${escapeHtml(getStatusLabel(m.statusKey))}
            </span>
          </div>
          <div class="med-meta">
            ${
              schLabel
                ? `<span class="med-schedule ${getScheduleChipClass(m.schedule)}">${escapeHtml(schLabel)}</span>`
                : `<span></span>`
            }
            <span class="med-mfr" title="${escapeHtml(m.manufacturer)}">${highlightText(
              m.manufacturer,
              q
            )}</span>
          </div>
        </article>`;
      })
      .join('');

    dom.stockContainer.innerHTML = `<div class="medicine-grid">${cardsHtml}</div>`;
  }

  function renderErrorState() {
    if (!dom.stockContainer) return;
    dom.stockContainer.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
            <circle cx="12" cy="12" r="9" />
            <line x1="12" y1="8" x2="12" y2="12" stroke-linecap="round" />
            <circle cx="12" cy="16" r="0.6" fill="currentColor" />
          </svg>
        </div>
        <h3>${escapeHtml(t('errTitle'))}</h3>
        <p>${escapeHtml(t('errDesc'))}</p>
        <button type="button" class="btn btn-primary btn-sm" id="retryLoadBtn">
          ${escapeHtml(t('btnRetry'))}
        </button>
      </div>
    `;
    document.getElementById('retryLoadBtn')?.addEventListener('click', loadData);
  }

  function clearAllFilters() {
    state.search = '';
    state.status = 'all';
    state.sort = 'name-asc';
    if (dom.searchInput) dom.searchInput.value = '';
    if (dom.searchClear) dom.searchClear.classList.add('hidden');
    if (dom.searchKbdHint) dom.searchKbdHint.classList.remove('hidden');
    if (dom.sortSelect) dom.sortSelect.value = 'name-asc';

    document.querySelectorAll('.status-pill').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-status') === 'all');
    });

    renderStockList();
  }

  function openQrModal(triggerEl) {
    if (!dom.qrModal) return;
    state.lastTriggerEl = triggerEl || document.activeElement;
    dom.qrModal.classList.add('open');
    dom.qrModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    dom.closeQrModal?.focus();
  }

  function closeQrModal() {
    if (!dom.qrModal || !dom.qrModal.classList.contains('open')) return;
    dom.qrModal.classList.remove('open');
    dom.qrModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (state.lastTriggerEl && typeof state.lastTriggerEl.focus === 'function') {
      state.lastTriggerEl.focus();
    }
  }

  function readPreviewOverride() {
    try {
      const raw = localStorage.getItem(CONFIG.PREVIEW_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.shop && Array.isArray(parsed.medicines)) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }

  function hydratePayload(raw, isPreview) {
    state.isLivePreview = isPreview;
    state.data = {
      shop: normalizeShop(raw.shop),
      medicines: (raw.medicines || []).map(normalizeMedicine)
    };
    applyStaticI18n();
    renderShopAndPharmacist();
    renderStockSummary();
    renderStockList();
  }

  async function loadData() {
    const preview = readPreviewOverride();
    if (preview) {
      hydratePayload(preview, true);
      return;
    }

    try {
      const res = await fetch(CONFIG.DATA_URL, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      hydratePayload(json, false);
    } catch (err) {
      console.error('Failed to load stock data:', err);
      applyStaticI18n();
      renderErrorState();
      if (dom.resultsCount) dom.resultsCount.textContent = t('errTitle');
    }
  }

  function syncSearchAffordance() {
    const hasText = state.search.length > 0;
    dom.searchClear?.classList.toggle('hidden', !hasText);
    dom.searchKbdHint?.classList.toggle('hidden', hasText);
  }

  function bindEvents() {
    // Language switcher
    document.querySelectorAll('.lang-switch button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lang = btn.getAttribute('data-lang') === 'hi' ? 'hi' : 'en';
        if (lang === state.lang) return;
        state.lang = lang;
        saveLang(lang);
        applyStaticI18n();
        if (state.data) {
          renderShopAndPharmacist();
          renderStockList();
        }
      });
    });

    // Reset live admin preview
    dom.resetPreviewBtn?.addEventListener('click', () => {
      try {
        localStorage.removeItem(CONFIG.PREVIEW_STORAGE_KEY);
      } catch {
        // ignore
      }
      showToast(t('toastResetPreview'), 'ok');
      loadData();
    });

    // Search input
    dom.searchInput?.addEventListener('input', (e) => {
      state.search = e.target.value;
      syncSearchAffordance();
      renderStockList();
    });

    dom.searchClear?.addEventListener('click', () => {
      state.search = '';
      if (dom.searchInput) {
        dom.searchInput.value = '';
        dom.searchInput.focus();
      }
      syncSearchAffordance();
      renderStockList();
    });

    // Status filter pills
    document.querySelectorAll('.status-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.status = btn.getAttribute('data-status') || 'all';
        document.querySelectorAll('.status-pill').forEach((b) => b.classList.toggle('active', b === btn));
        renderStockList();
      });
    });

    // Sort select
    dom.sortSelect?.addEventListener('change', (e) => {
      state.sort = e.target.value;
      renderStockList();
    });

    // Copy buttons
    document.querySelectorAll('.copy-btn[data-copy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!state.data) return;
        const target = btn.getAttribute('data-copy');
        const shop = state.data.shop;
        if (target === 'form20') copyToClipboard(shop.licence_no_20, btn);
        else if (target === 'form21') copyToClipboard(shop.licence_no_21, btn);
        else if (target === 'reg') copyToClipboard(shop.pharmacist_reg_no, btn);
        else if (target === 'domain') copyToClipboard(getPermanentDomainUrl(shop), btn);
      });
    });

    // QR Modal triggers
    [dom.headerQrBtn, dom.openQrBtn, dom.standeeBtn, dom.footerQrBtn, dom.dockQr, dom.qrMiniBox].forEach(
      (el) => {
        el?.addEventListener('click', () => openQrModal(el));
      }
    );

    dom.qrMiniBox?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openQrModal(dom.qrMiniBox);
      }
    });

    dom.closeQrModal?.addEventListener('click', closeQrModal);
    dom.cancelQrModalBtn?.addEventListener('click', closeQrModal);

    dom.qrModal?.addEventListener('click', (e) => {
      if (e.target === dom.qrModal) closeQrModal();
    });

    dom.printStandeeBtn?.addEventListener('click', () => {
      window.print();
    });

    dom.copyStandeeUrlBtn?.addEventListener('click', () => {
      if (!state.data) return;
      copyToClipboard(getPermanentDomainUrl(state.data.shop));
    });

    // Keyboard shortcuts: '/' focuses search, 'Escape' closes modal or clears search
    document.addEventListener('keydown', (e) => {
      const tag = (e.target?.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
      const modalOpen = Boolean(dom.qrModal?.classList.contains('open'));

      if (e.key === 'Escape') {
        if (modalOpen) {
          e.preventDefault();
          closeQrModal();
        } else if (state.search && document.activeElement === dom.searchInput) {
          state.search = '';
          dom.searchInput.value = '';
          syncSearchAffordance();
          renderStockList();
        }
        return;
      }

      if (e.key === '/' && !typing && !modalOpen) {
        e.preventDefault();
        dom.searchInput?.focus();
      }
    });
  }

  function init() {
    cacheDom();
    bindEvents();
    applyStaticI18n();
    loadData();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
