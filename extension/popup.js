/* Popup Ringkas: isi dari tab aktif / pending menu konteks, panggil API,
   tampilkan hasil tanpa https (persis website), simpan riwayat lokal. */
(function () {
  'use strict';

  var lib = globalThis.RingkasLib;
  var HISTORY_KEY = 'historyItems';
  var PENDING_KEY = 'pendingUrl';
  var SETTINGS_KEY = lib.SETTINGS_KEY;
  var HISTORY_MAX = 8;

  var form = document.getElementById('shortenForm');
  var urlInput = document.getElementById('urlInput');
  var tabNote = document.getElementById('tabNote');
  var useAlias = document.getElementById('useAlias');
  var aliasRow = document.getElementById('aliasRow');
  var aliasInput = document.getElementById('aliasInput');
  var useOptions = document.getElementById('useOptions');
  var optionsRow = document.getElementById('optionsRow');
  var expirySelect = document.getElementById('expirySelect');
  var passwordInput = document.getElementById('passwordInput');
  var shortenButton = document.getElementById('shortenButton');
  var message = document.getElementById('message');
  var autoCopyToggle = document.getElementById('autoCopyToggle');
  var autoShortenToggle = document.getElementById('autoShortenToggle');
  var resultPanel = document.getElementById('resultPanel');
  var resultText = document.getElementById('resultText');
  var resultMeta = document.getElementById('resultMeta');
  var resultClicks = document.getElementById('resultClicks');
  var refreshClicksButton = document.getElementById('refreshClicksButton');
  var resultLock = document.getElementById('resultLock');
  var resultExpiry = document.getElementById('resultExpiry');
  var resultNote = document.getElementById('resultNote');
  var copyDisplayButton = document.getElementById('copyDisplayButton');
  var copyFullButton = document.getElementById('copyFullButton');
  var openButton = document.getElementById('openButton');
  var qrToggleButton = document.getElementById('qrToggleButton');
  var qrPanel = document.getElementById('qrPanel');
  var qrImage = document.getElementById('qrImage');
  var downloadQrSvgButton = document.getElementById('downloadQrSvgButton');
  var historyList = document.getElementById('historyList');
  var historyEmpty = document.getElementById('historyEmpty');
  var clearHistoryButton = document.getElementById('clearHistoryButton');
  var toast = document.getElementById('toast');
  var settingsToggle = document.getElementById('settingsToggle');
  var settingsPanel = document.getElementById('settingsPanel');
  var clearUrlButton = document.getElementById('clearUrlButton');
  var historySection = document.getElementById('historySection');
  var historyLatest = document.getElementById('historyLatest');
  var historyLatestText = document.getElementById('historyLatestText');
  var historyLatestCopy = document.getElementById('historyLatestCopy');
  var historyToggle = document.getElementById('historyToggle');
  var historyToggleLabel = document.getElementById('historyToggleLabel');
  var historyFull = document.getElementById('historyFull');

  var currentResult = null;
  var latestHistoryItem = null;
  var historyExpanded = false;
  var toastTimer = null;
  var copyFeedbackTimer = null;
  var clearArmed = false;
  var clearArmTimer = null;
  var settings = { autoCopy: true, autoShorten: false };
  var inFlight = false;

  function showMessage(text) {
    if (!text) {
      message.hidden = true;
      message.textContent = '';
      return;
    }
    message.textContent = text;
    message.hidden = false;
  }

  /* Toast sukses/info memakai #toast tersendiri; timer-nya tidak pernah
     menyentuh #message, jadi error tidak terhapus oleh toast. */
  function showToast(text) {
    if (!toast) return;
    if (toastTimer) clearTimeout(toastTimer);
    if (!text) {
      toast.hidden = true;
      toast.textContent = '';
      return;
    }
    toast.textContent = text;
    toast.hidden = false;
    toastTimer = setTimeout(function () {
      toast.hidden = true;
      toast.textContent = '';
    }, 2600);
  }

  function showTransient(text) {
    showToast(text);
  }

  function storageGet(keys) {
    return new Promise(function (resolve) {
      try {
        chrome.storage.local.get(keys, function (items) {
          void chrome.runtime.lastError;
          resolve(items || {});
        });
      } catch (e) {
        resolve({});
      }
    });
  }

  function storageSet(values) {
    return new Promise(function (resolve) {
      try {
        chrome.storage.local.set(values, function () {
          void chrome.runtime.lastError;
          resolve();
        });
      } catch (e) {
        resolve();
      }
    });
  }

  function storageRemove(key) {
    return new Promise(function (resolve) {
      try {
        chrome.storage.local.remove(key, function () {
          void chrome.runtime.lastError;
          resolve();
        });
      } catch (e) {
        resolve();
      }
    });
  }

  async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return text;
      } catch (e) {
        // Fallback ke execCommand bila fokus popup hilang saat request async selesai.
      }
    }
    var area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    var copied = false;
    try {
      copied = document.execCommand('copy');
    } finally {
      area.remove();
    }
    if (!copied) throw new Error('penyalinan ditolak browser');
    return text;
  }

  async function handleCopy(text, label) {
    try {
      await copyText(text);
      showTransient('Tersalin: ' + text + label);
      return true;
    } catch (e) {
      showMessage('Tidak bisa menyalin otomatis. Salin manual teksnya ya.');
      return false;
    }
  }

  function openFull(fullUrl) {
    if (chrome.tabs && chrome.tabs.create) {
      chrome.tabs.create({ url: fullUrl });
    } else {
      window.open(fullUrl, '_blank');
    }
  }

  function sanitizeHistory(items) {
    if (!Array.isArray(items)) return [];
    return items
      .filter(function (item) {
        return item && typeof item.code === 'string' && item.code;
      })
      .slice(0, HISTORY_MAX)
      .map(function (item) {
        return {
          code: item.code,
          shortUrl: item.shortUrl ? lib.formatFull(item.shortUrl) : lib.fullFromCode(item.code),
          originalUrl: typeof item.originalUrl === 'string' ? item.originalUrl : '',
          createdAt: typeof item.createdAt === 'string' ? item.createdAt : '',
        };
      });
  }

  async function loadHistory() {
    var stored = await storageGet(HISTORY_KEY);
    return sanitizeHistory(stored[HISTORY_KEY]);
  }

  async function saveHistory(items) {
    await storageSet({ historyItems: items.slice(0, HISTORY_MAX) });
  }

  async function addToHistory(result) {
    var items = await loadHistory();
    var entry = {
      code: result.code,
      shortUrl: result.full,
      originalUrl: result.originalUrl || urlInput.value.trim(),
      createdAt: new Date().toISOString(),
    };
    var deduped = items.filter(function (item) {
      return item.code !== entry.code;
    });
    var next = [entry].concat(deduped).slice(0, HISTORY_MAX);
    await saveHistory(next);
    return next;
  }

  async function removeFromHistory(code) {
    var items = await loadHistory();
    await saveHistory(
      items.filter(function (item) {
        return item.code !== code;
      }),
    );
    await renderHistory();
  }

  var SVG_ATTRS =
    'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';
  var ICON_COPY =
    '<svg ' + SVG_ATTRS + '><rect x="9" y="9" width="13" height="13" rx="2"/>' +
    '<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  var ICON_LINK =
    '<svg ' + SVG_ATTRS + '><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>' +
    '<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';
  var ICON_EXTERNAL =
    '<svg ' + SVG_ATTRS + '><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>' +
    '<polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';
  var ICON_TRASH =
    '<svg ' + SVG_ATTRS + '><polyline points="3 6 5 6 21 6"/>' +
    '<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';

  function makeIconButton(svg, label, className, onClick) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.innerHTML = svg;
    btn.setAttribute('aria-label', label);
    btn.title = label;
    if (className) btn.className = className;
    btn.addEventListener('click', onClick);
    return btn;
  }

  /* Baris "Terakhir" disembunyikan bila hasil yang sedang tampil sudah
     merupakan item riwayat teratas yang sama, agar link tidak dobel. */
  function syncHistoryLatest() {
    if (!historyLatest) return;
    var duplicate = !!(
      currentResult &&
      latestHistoryItem &&
      currentResult.code === latestHistoryItem.code
    );
    historyLatest.hidden = !latestHistoryItem || historyExpanded || duplicate;
  }

  async function renderHistory() {
    var items = await loadHistory();
    historyList.textContent = '';
    historyEmpty.hidden = items.length > 0;
    clearHistoryButton.hidden = items.length === 0;
    /* Riwayat ringkas: storage tetap maks 8 item (cache tidak rusak), layar
       utama hanya menampilkan item terbaru + tombol buka daftar penuh. */
    if (items.length === 0) historyExpanded = false;
    latestHistoryItem = items.length > 0 ? items[0] : null;
    historySection.hidden = items.length === 0;
    syncHistoryLatest();
    if (historyLatestText) {
      historyLatestText.textContent = latestHistoryItem
        ? lib.formatDisplay(latestHistoryItem.shortUrl)
        : '';
    }
    if (historyToggle) {
      historyToggle.hidden = items.length === 0;
      if (historyToggleLabel) {
        historyToggleLabel.textContent = historyExpanded
          ? 'Tutup riwayat'
          : 'Semua riwayat (' + items.length + ')';
      }
      historyToggle.setAttribute('aria-expanded', historyExpanded ? 'true' : 'false');
    }
    if (historyFull) historyFull.hidden = !historyExpanded;

    items.forEach(function (item) {
      var display = lib.formatDisplay(item.shortUrl);
      var full = lib.formatFull(item.shortUrl);
      var li = document.createElement('li');

      var shortEl = document.createElement('div');
      shortEl.className = 'item-short';
      shortEl.textContent = display;

      var actions = document.createElement('div');
      actions.className = 'item-actions';
      actions.appendChild(
        makeIconButton(ICON_COPY, 'Salin', '', function () {
          handleCopy(display, '');
        }),
      );
      actions.appendChild(
        makeIconButton(ICON_LINK, 'Lengkap', '', function () {
          handleCopy(full, '');
        }),
      );
      actions.appendChild(
        makeIconButton(ICON_EXTERNAL, 'Buka', '', function () {
          openFull(full);
        }),
      );
      actions.appendChild(
        makeIconButton(ICON_TRASH, 'Hapus', 'ghost', function () {
          removeFromHistory(item.code);
        }),
      );

      li.appendChild(shortEl);
      if (item.originalUrl) {
        var originalEl = document.createElement('div');
        originalEl.className = 'item-original';
        originalEl.textContent = item.originalUrl;
        li.appendChild(originalEl);
      }
      li.appendChild(actions);
      historyList.appendChild(li);
    });
  }

  var qrObjectUrl = null;

  function revokeQrObjectUrl() {
    if (qrObjectUrl) {
      URL.revokeObjectURL(qrObjectUrl);
      qrObjectUrl = null;
    }
  }

  async function refreshCurrentStats(code) {
    if (!code || !resultClicks) return;
    var stats = await lib.fetchStatsWithFetch(fetch, code);
    if (stats.ok && currentResult && currentResult.code === code) {
      resultClicks.textContent = stats.clicks + ' klik';
    }
  }

  function showResult(result, fromHistory) {
    currentResult = result;
    resultText.textContent = result.display;
    resultNote.hidden = !fromHistory;
    if (resultMeta) resultMeta.hidden = false;
    if (resultClicks) resultClicks.textContent = '0 klik';
    if (resultLock) resultLock.hidden = !result.hasPassword;
    if (resultExpiry) {
      if (result.expiresAt) {
        resultExpiry.textContent = 'Berbatas waktu';
        resultExpiry.hidden = false;
      } else {
        resultExpiry.hidden = true;
      }
    }
    if (qrPanel) qrPanel.hidden = true;
    if (qrToggleButton) qrToggleButton.setAttribute('aria-expanded', 'false');
    revokeQrObjectUrl();
    resultPanel.hidden = false;
    syncHistoryLatest();
    void refreshCurrentStats(result.code);
  }

  function clearResult() {
    currentResult = null;
    resultPanel.hidden = true;
    resultText.textContent = '';
    resultNote.hidden = true;
    if (resultMeta) resultMeta.hidden = true;
    if (qrPanel) qrPanel.hidden = true;
    revokeQrObjectUrl();
    syncHistoryLatest();
  }

  async function initFromTabOrPending() {
    var stored = await storageGet(PENDING_KEY);
    var pending = stored[PENDING_KEY];
    if (pending && lib.isShortenableUrl(pending)) {
      urlInput.value = pending;
      await storageRemove(PENDING_KEY);
      return true;
    }
    if (pending) await storageRemove(PENDING_KEY);

    try {
      var tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      var active = tabs && tabs[0];
      if (active && lib.isShortenableUrl(active.url)) {
        urlInput.value = active.url;
      } else {
        tabNote.textContent = 'Tab ini tidak bisa diringkas. Tempel tautan manual.';
        tabNote.hidden = false;
      }
    } catch (e) {
      tabNote.textContent = 'Tab ini tidak bisa diringkas. Tempel tautan manual.';
      tabNote.hidden = false;
    }
    return false;
  }

  useAlias.addEventListener('change', function () {
    aliasRow.hidden = !useAlias.checked;
    if (useAlias.checked) aliasInput.focus();
  });

  if (useOptions && optionsRow) {
    useOptions.addEventListener('change', function () {
      optionsRow.hidden = !useOptions.checked;
    });
  }

  if (refreshClicksButton) {
    refreshClicksButton.addEventListener('click', function () {
      if (currentResult) void refreshCurrentStats(currentResult.code);
    });
  }

  if (qrToggleButton && qrPanel && qrImage) {
    qrToggleButton.addEventListener('click', async function () {
      if (!currentResult) return;
      var willShow = qrPanel.hidden;
      qrPanel.hidden = !willShow;
      qrToggleButton.setAttribute('aria-expanded', willShow ? 'true' : 'false');
      if (willShow) {
        try {
          var res = await fetch(lib.buildQrUrl(currentResult.code));
          if (!res.ok) throw new Error('QR gagal dimuat');
          var blob = await res.blob();
          revokeQrObjectUrl();
          qrObjectUrl = URL.createObjectURL(blob);
          qrImage.src = qrObjectUrl;
        } catch (e) {
          qrPanel.hidden = true;
          qrToggleButton.setAttribute('aria-expanded', 'false');
          showMessage('Kode QR belum dapat dimuat saat ini.');
        }
      }
    });
  }

  if (downloadQrSvgButton) {
    downloadQrSvgButton.addEventListener('click', async function () {
      if (!currentResult) return;
      try {
        var res = await fetch(lib.buildQrUrl(currentResult.code));
        if (!res.ok) throw new Error('QR gagal diunduh');
        var blob = await res.blob();
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'qr-rks-' + currentResult.code + '.svg';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showTransient('Mengunduh qr-rks-' + currentResult.code + '.svg');
      } catch (e) {
        showMessage('QR SVG belum berhasil diunduh.');
      }
    });
  }

  if (settingsToggle && settingsPanel) {
    settingsToggle.addEventListener('click', function () {
      settingsPanel.hidden = !settingsPanel.hidden;
      settingsToggle.setAttribute('aria-expanded', settingsPanel.hidden ? 'false' : 'true');
    });
  }

  function syncClearUrlButton() {
    if (clearUrlButton) clearUrlButton.hidden = !urlInput.value;
  }

  if (clearUrlButton) {
    clearUrlButton.addEventListener('click', function () {
      urlInput.value = '';
      syncClearUrlButton();
      clearResult();
      showMessage('');
      showToast('');
      urlInput.focus();
    });
  }

  if (historyToggle) {
    historyToggle.addEventListener('click', async function () {
      historyExpanded = !historyExpanded;
      await renderHistory();
    });
  }

  if (historyLatestCopy) {
    historyLatestCopy.addEventListener('click', function () {
      if (latestHistoryItem) handleCopy(lib.formatDisplay(latestHistoryItem.shortUrl), '');
    });
  }

  async function saveSettings() {
    var toSave = {};
    toSave[SETTINGS_KEY] = settings;
    await storageSet(toSave);
  }

  autoCopyToggle.addEventListener('change', async function () {
    settings = { autoCopy: autoCopyToggle.checked, autoShorten: settings.autoShorten };
    await saveSettings();
    showTransient(settings.autoCopy ? 'Salin otomatis aktif.' : 'Salin otomatis nonaktif.');
  });

  if (autoShortenToggle) {
    autoShortenToggle.addEventListener('change', async function () {
      settings = { autoCopy: settings.autoCopy, autoShorten: autoShortenToggle.checked };
      await saveSettings();
      showTransient(
        settings.autoShorten ? 'Ringkas otomatis saat popup dibuka aktif.' : 'Ringkas otomatis nonaktif.',
      );
    });
  }

  /* Ketikan pengguna (event 'input' hanya dari edit manual, bukan set
     programatis saat load) menyingkirkan hasil lama agar tidak tertukar. */
  urlInput.addEventListener('input', function () {
    syncClearUrlButton();
    if (currentResult) clearResult();
    if (!inFlight) showMessage('');
  });

  async function loadSettings() {
    var stored = await storageGet(SETTINGS_KEY);
    settings = lib.parseSettings(stored[SETTINGS_KEY]);
    autoCopyToggle.checked = settings.autoCopy;
    if (autoShortenToggle) autoShortenToggle.checked = settings.autoShorten;
  }

  copyDisplayButton.addEventListener('click', async function () {
    if (!currentResult) return;
    var ok = await handleCopy(currentResult.display, '');
    if (!ok) return;
    copyDisplayButton.textContent = 'Tersalin ✓';
    if (copyFeedbackTimer) clearTimeout(copyFeedbackTimer);
    copyFeedbackTimer = setTimeout(function () {
      copyDisplayButton.textContent = 'Salin';
    }, 1800);
  });
  copyFullButton.addEventListener('click', function () {
    if (currentResult) handleCopy(currentResult.full, '');
  });
  openButton.addEventListener('click', function () {
    if (currentResult) openFull(currentResult.full);
  });

  clearHistoryButton.addEventListener('click', async function () {
    /* Konfirmasi 2 klik: klik pertama mempersenjatai tombol selama 3 detik. */
    if (!clearArmed) {
      clearArmed = true;
      clearHistoryButton.textContent = 'Yakin hapus semua?';
      clearHistoryButton.classList.add('armed');
      if (clearArmTimer) clearTimeout(clearArmTimer);
      clearArmTimer = setTimeout(function () {
        clearArmed = false;
        clearHistoryButton.textContent = 'Hapus semua';
        clearHistoryButton.classList.remove('armed');
      }, 3000);
      return;
    }
    if (clearArmTimer) clearTimeout(clearArmTimer);
    clearArmed = false;
    clearHistoryButton.textContent = 'Hapus semua';
    clearHistoryButton.classList.remove('armed');
    await saveHistory([]);
    historyExpanded = false;
    await renderHistory();
    showTransient('Riwayat dihapus.');
  });

  function setBusy(busy) {
    shortenButton.disabled = busy;
    shortenButton.textContent = busy ? 'Meringkas…' : 'Ringkas';
  }

  async function maybeAutoCopy(result) {
    if (!settings.autoCopy) return;
    try {
      await copyText(result.display);
      showTransient('Tersalin: ' + result.display);
    } catch (e) {
      // Jangan mengaku tersalin: hasil tetap tampil dengan tombol Salin manual.
      showMessage('Tautan berhasil diringkas, tapi salin otomatis ditolak browser. Pakai tombol Salin ya.');
    }
  }

  /* Satu jalur untuk auto-flow saat popup dibuka dan klik Ringkas manual.
     Guard inFlight mencegah request ganda bila Ringkas diklik berulang.
     Cache riwayat hanya dipakai tanpa alias pilihan pengguna. */
  async function performShorten(options) {
    var alias = (options && options.alias) || '';
    var expiresIn = (options && options.expiresIn) || '';
    var password = (options && options.password) || '';
    if (inFlight) return null;
    clearResult();
    showMessage('');
    showToast('');

    var validationError = lib.validateShortenInput(urlInput.value, alias, password);
    if (validationError) {
      showMessage(validationError);
      return null;
    }

    inFlight = true;
    setBusy(true);
    if (options && options.fromAuto) showMessage('Meringkas…');
    try {
      if (!alias && !expiresIn && !password) {
        var history = await loadHistory();
        var cached = lib.findHistoryByUrl(history, urlInput.value);
        if (cached) {
          var cachedResult = {
            ok: true,
            code: cached.code,
            originalUrl: cached.originalUrl || '',
            shortUrl: lib.formatFull(cached.shortUrl),
            display: lib.formatDisplay(cached.shortUrl),
            full: lib.formatFull(cached.shortUrl),
          };
          showResult(cachedResult, true);
          showMessage('');
          await maybeAutoCopy(cachedResult);
          return cachedResult;
        }
      }

      var result = await lib.shortenWithFetch(fetch, urlInput.value, alias, {
        expiresIn: expiresIn,
        password: password,
      });
      if (!result.ok) {
        showMessage(result.error);
        return null;
      }
      if (passwordInput) passwordInput.value = '';
      showResult(result, false);
      showMessage('');
      await addToHistory(result);
      await renderHistory();
      await maybeAutoCopy(result);
      return result;
    } finally {
      inFlight = false;
      setBusy(false);
    }
  }

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (inFlight) return;
    var alias = useAlias.checked ? aliasInput.value : '';
    var expiresIn = useOptions && useOptions.checked && expirySelect ? expirySelect.value : '';
    var password = useOptions && useOptions.checked && passwordInput ? passwordInput.value : '';
    await performShorten({
      alias: alias,
      expiresIn: expiresIn,
      password: password,
      fromAuto: false,
    });
  });

  (async function init() {
    await loadSettings();
    var openedFromPending = await initFromTabOrPending();
    await renderHistory();
    syncClearUrlButton();
    urlInput.focus();
    if ((openedFromPending || settings.autoShorten) && lib.isShortenableUrl(urlInput.value)) {
      // Hanya ringkas otomatis bila dibuka dari menu konteks atau pengguna mengaktifkan setting.
      await performShorten({ alias: '', fromAuto: true });
    } else if (urlInput.value) {
      urlInput.select();
    }
  })();
})();
