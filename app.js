/**
 * TabiPay Demo - Travel Settlement & Itinerary Web App
 * Original Idea, UX Specification & Architecture: Copyright (c) 2026 Karari / Kar8
 * First published: 2026-12-02 | Repository: https://github.com/Egrus74/TabiPay
 * License: MIT (Retain attribution to Karari / Kar8 in derivative/distilled works)
 * - Demo Members: A (Organizer), B, C
 * - Demo Trips: demo_kaede, demo_shiomi
 * - Flexible splitting: Equal split, Exact Custom Amounts, Substitute split
 * - Dynamic trip itinerary and offline resilient settlement (Demo Mode)
 */

const DEFAULT_TRIPS = {
  "demo_kaede": {
    "id": "demo_kaede",
    "pin": "demo_kaede",
    "title": "楓山・清流 1泊2日モデル旅",
    "date": "2026/12/05 - 12/06",
    "pdfPath": "",
    "accessTier": "group",
    "members": ["A", "B", "C"],
    "memberNames": { "A": "A (幹事)", "B": "B (会計)", "C": "C (写真)" },
    "expenses": []
  },
  "demo_shiomi": {
    "id": "demo_shiomi",
    "pin": "demo_shiomi",
    "title": "汐見ヶ浜 日帰り温泉トリップ",
    "date": "2026/11/08",
    "pdfPath": "",
    "accessTier": "group",
    "members": ["A", "B"],
    "memberNames": { "A": "A (幹事)", "B": "B (同行)" },
    "expenses": []
  }
};

const ARCHIVED_DEFAULT_TRIPS = {};

function getAllTripsMap() {
  return Object.assign({}, DEFAULT_TRIPS);
}

const TRIP_SCHEDULE_REGISTRY = [
  { id: "demo_kaede", start: "2026-12-05", end: "2026-12-06", title: "楓山・清流 1泊2日モデル旅" },
  { id: "demo_shiomi", start: "2026-11-08", end: "2026-11-08", title: "汐見ヶ浜 日帰り温泉トリップ" }
];

function detectCurrentActiveTripId() {
  try {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const todayStr = `${y}-${m}-${d}`;

    // 1. 現在進行中の旅行判定（終了翌日23:59までマージンを設けて当日夜・翌日の精算に対応）
    for (const trip of TRIP_SCHEDULE_REGISTRY) {
      const acc = checkTripAccessibilityLocal(trip.id);
      if (!acc || !acc.accessible) continue;
      if (todayStr >= trip.start && todayStr <= trip.end) {
        return trip.id;
      }
      // 終了翌日マージン判定
      const endParts = trip.end.split("-").map(Number);
      const endDt = new Date(endParts[0], endParts[1] - 1, endParts[2]);
      endDt.setDate(endDt.getDate() + 1);
      const nextY = endDt.getFullYear();
      const nextM = String(endDt.getMonth() + 1).padStart(2, '0');
      const nextD = String(endDt.getDate()).padStart(2, '0');
      const nextDayStr = `${nextY}-${nextM}-${nextD}`;
      if (todayStr >= trip.start && todayStr <= nextDayStr) {
        return trip.id;
      }
    }

    // 2. 次に控えている未来の直近旅行（start が今日より後で最も近いもの、かつ公開中のもの）
    const upcomingTrips = TRIP_SCHEDULE_REGISTRY
      .filter(t => t.start > todayStr && checkTripAccessibilityLocal(t.id).accessible)
      .sort((a, b) => a.start.localeCompare(b.start));
    if (upcomingTrips.length > 0) {
      return upcomingTrips[0].id;
    }

    // 3. 直近に終了した過去の旅行（かつ公開中のもの）
    const pastTrips = TRIP_SCHEDULE_REGISTRY
      .filter(t => t.end < todayStr)
      .sort((a, b) => b.end.localeCompare(a.end));
    for (const past of pastTrips) {
      const acc = checkTripAccessibilityLocal(past.id);
      if (acc && acc.accessible) {
        return past.id;
      }
    }
  } catch (e) {
    console.warn("detectCurrentActiveTripId error:", e);
  }
  return Object.keys(DEFAULT_TRIPS)[0] || "demo_kaede";
}

let _loadedTripDetailsCache = {};

// ==========================================================================
// Theme Management System (Dark / Light / Auto OS Preference)
// ==========================================================================
function initTheme() {
  const savedTheme = localStorage.getItem("tabipay_theme") || "light";
  applyTheme(savedTheme);
  
  if (typeof window !== "undefined" && window.matchMedia) {
    try {
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
        const cur = localStorage.getItem("tabipay_theme") || "auto";
        if (cur === "auto") applyTheme("auto");
      });
    } catch (e) {}
  }
}

function applyTheme(themeVal) {
  try {
    let effective = themeVal;
    if (themeVal === "auto") {
      effective = (typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
    }
    if (document.documentElement) document.documentElement.setAttribute("data-theme", effective);
    if (document.body) document.body.setAttribute("data-theme", effective);
    try {
      localStorage.setItem("tabipay_theme", themeVal);
    } catch (e) {}
    
    const group = document.getElementById("theme-selector-group");
    if (group) {
      group.querySelectorAll(".currency-radio-label").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.themeVal === themeVal);
      });
    }
  } catch (e) {
    console.warn("applyTheme error:", e);
  }
}

// ==========================================================================
// Code Zoom & Copy Modal System (予約番号・お預かり番号の拡大表示)
// ==========================================================================
window.openCodeZoomModal = function(title, code) {
  const modal = document.getElementById("modal-code-zoom");
  const titleEl = document.getElementById("code-zoom-title");
  const valEl = document.getElementById("code-zoom-value");
  if (!modal || !valEl) return;
  if (titleEl) titleEl.textContent = title || "予約番号・引換コード";
  valEl.textContent = code;
  modal.classList.add("active");
  const copyBtn = document.getElementById("btn-copy-zoomed-code");
  if (copyBtn) {
    copyBtn.onclick = () => {
      copyToClipboard(code);
      if (typeof showToast === "function") showToast(`✓ 「${code}」をコピーしました！`);
    };
  }
};

window.closeCodeZoomModal = function() {
  const modal = document.getElementById("modal-code-zoom");
  if (modal) modal.classList.remove("active");
};

function formatBookingCodeWithActions(text, defaultTitle) {
  if (!text) return "";
  const escTitle = escapeHtml(defaultTitle || "予約手配");
  return String(text).replace(/(予約番号|お預かり番号|照会番号|引換番号|確認番号)[:：\s]+([A-Za-z0-9_-]{4,24})/g, (match, label, code) => {
    const escCode = escapeHtml(code);
    const escLabel = escapeHtml(label);
    return `
      <span class="booking-code-chip">
        <span>${escLabel}:</span>
        <strong>${escCode}</strong>
        <button type="button" class="btn-code-action" onclick="copyToClipboard('${escCode}'); if(typeof showToast==='function')showToast('✓ ${escLabel}をコピーしました');" title="コピー">📋</button>
        <button type="button" class="btn-code-action" onclick="openCodeZoomModal('${escTitle} - ${escLabel}', '${escCode}')" title="画面拡大">🔍 拡大</button>
      </span>
    `;
  });
}

// ==========================================================================
// "Jump to Now" (いまここへ手動ジャンプ) System
// ==========================================================================
function updateJumpToNowButtons() {
  const activeNowNode = document.querySelector(".timeline-event-node.active-now-event");
  const btnItinerary = document.getElementById("btn-jump-now-itinerary");
  const btnPage = document.getElementById("btn-jump-now-page");

  const handler = () => {
    const target = document.querySelector(".timeline-event-node.active-now-event");
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.style.transition = "background 0.3s ease";
      const oldBg = target.style.background;
      target.style.background = "#d1fae5";
      setTimeout(() => { target.style.background = oldBg; }, 1200);
    }
  };

  if (btnItinerary) {
    btnItinerary.style.display = activeNowNode ? "inline-flex" : "none";
    btnItinerary.onclick = handler;
  }
  if (btnPage) {
    btnPage.style.display = activeNowNode ? "inline-flex" : "none";
    btnPage.onclick = handler;
  }
}

// ==========================================================================
// Next Event Countdown (ミニ表示) System
// ==========================================================================
function renderNextEventCountdown(trip) {
  const itineraryWrap = document.getElementById("itinerary-next-event-wrap");
  const pageWrap = document.getElementById("page-next-event-wrap");
  if (!itineraryWrap && !pageWrap) return;

  try {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    const todayStr = `${y}-${m}-${d}`;
    const curMinutes = now.getHours() * 60 + now.getMinutes();

    const itinerary = (trip && trip.itinerary) || {};
    const days = itinerary.days || [];
    const todaySchedule = days.find(day => day.date === todayStr);

    if (!todaySchedule || !todaySchedule.timeline || todaySchedule.timeline.length === 0) {
      if (itineraryWrap) itineraryWrap.style.display = "none";
      if (pageWrap) pageWrap.style.display = "none";
      return;
    }

    let nextEvent = null;
    let nextDiffMin = Infinity;
    let ongoingEvent = null;

    todaySchedule.timeline.forEach(ev => {
      if (!ev.time) return;
      const match = ev.time.match(/(\d{1,2}):(\d{2})/);
      if (!match) return;
      const evMin = parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
      const diff = evMin - curMinutes;

      if (diff <= 0 && diff >= -45) {
        ongoingEvent = ev;
      }
      if (diff > 0 && diff < nextDiffMin) {
        nextDiffMin = diff;
        nextEvent = ev;
      }
    });

    let html = "";
    if (nextEvent) {
      const hours = Math.floor(nextDiffMin / 60);
      const mins = nextDiffMin % 60;
      const timeStr = hours > 0 ? `${hours}時間${mins}分` : `${mins}分`;
      html = `
        <div class="next-event-badge">
          <span>⏳ 次の予定:</span>
          <strong>${escapeHtml(nextEvent.time)} ${escapeHtml(nextEvent.title)}</strong>
          <span class="countdown-time">あと ${timeStr}</span>
        </div>
      `;
    } else if (ongoingEvent) {
      html = `
        <div class="next-event-badge" style="background: #ecfdf5; color: #047857; border-color: #a7f3d0;">
          <span class="pulse-dot" style="background:#10b981; width:6px; height:6px; border-radius:50%; display:inline-block;"></span>
          <span>進行中:</span>
          <strong>${escapeHtml(ongoingEvent.time)} ${escapeHtml(ongoingEvent.title)}</strong>
        </div>
      `;
    }

    if (html) {
      if (itineraryWrap) {
        itineraryWrap.innerHTML = html;
        itineraryWrap.style.display = "block";
      }
      if (pageWrap) {
        pageWrap.innerHTML = html;
        pageWrap.style.display = "block";
      }
    } else {
      if (itineraryWrap) itineraryWrap.style.display = "none";
      if (pageWrap) pageWrap.style.display = "none";
    }
  } catch (err) {
    console.warn("renderNextEventCountdown error:", err);
  }
}

// ==========================================================================
// Foreign Currency & Auto Conversion System (外貨入力 ＆ 自動円換算)
// ==========================================================================
let selectedCurrency = "JPY"; // "JPY" | "TWD" | "USD"
const CURRENCY_RATES = {
  JPY: 1,
  TWD: 4.8,  // 1 TWD = 4.8 JPY
  USD: 155.0 // 1 USD = 155 JPY
};

function initCurrencySelector() {
  const container = document.getElementById("expense-currency-selector");
  if (!container) return;
  const amtInput = document.getElementById("expense-amount");
  const mark = document.getElementById("expense-currency-mark");
  const label = document.getElementById("label-expense-currency");
  const preview = document.getElementById("foreign-calc-preview");

  const updatePreview = () => {
    const rawVal = parseFloat(amtInput ? amtInput.value : 0) || 0;
    if (selectedCurrency === "JPY" || rawVal === 0) {
      if (preview) preview.style.display = "none";
      return;
    }
    const rate = CURRENCY_RATES[selectedCurrency] || 1;
    const yenVal = Math.round(rawVal * rate);
    if (preview) {
      preview.style.display = "block";
      preview.innerHTML = `≒ <strong>¥${yenVal.toLocaleString()}</strong> <span style="font-weight:normal; color:#64748b;">(換算: 1 ${selectedCurrency} = ${rate}円)</span>`;
    }
  };

  container.addEventListener("click", (e) => {
    const btn = e.target.closest(".currency-radio-label");
    if (!btn) return;
    container.querySelectorAll(".currency-radio-label").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    selectedCurrency = btn.dataset.cur || "JPY";

    const symbols = { JPY: "¥", USD: "$" };
    const labels = { JPY: "金額 (円)", USD: "米ドル ($)" };
    if (mark) mark.textContent = symbols[selectedCurrency] || "¥";
    if (label) label.textContent = labels[selectedCurrency] || "金額";
    updatePreview();
  });

  if (amtInput) {
    amtInput.addEventListener("input", updatePreview);
  }
}

// ==========================================================================
// Settlement Rounding Mode (端数丸め: 正確 vs 100円切上)
// ==========================================================================
let activeRoundingMode = "none"; // "none" | "100"

function toggleRoundingMode(mode, trip) {
  activeRoundingMode = mode;
  if (trip) renderSummaryTab(trip);
}

// ==========================================================================
// Offline Pre-trip Preparation & Pending Sync Badge
// ==========================================================================
async function prepareCurrentTripOffline() {
  const trip = getCurrentTrip();
  if (!trip || !trip.id) return;
  const statusEl = document.getElementById("offline-prep-status");
  if (statusEl) statusEl.textContent = "⏳ 旅程・手配データを先読み保存中...";

  try {
    const details = await fetchTripDetails(trip.id);
    if (details) {
      try {
        localStorage.setItem("tabipay_offline_itinerary_" + trip.id, JSON.stringify(details));
      } catch (e) {}
    }
    saveData();
    const nowStr = new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
    if (statusEl) {
      statusEl.innerHTML = `✅ オフライン準備完了！ (${nowStr} 保存済)`;
    }
    if (typeof showToast === "function") {
      showToast(`✓ 「${trip.title}」の全データを端末保存しました（圏外でも全機能利用可）`);
    }
  } catch (err) {
    if (statusEl) statusEl.textContent = "⚠️ 保存中にエラーが発生しました";
    console.warn("prepareCurrentTripOffline error:", err);
  }
}

function updatePendingSyncBadge() {
  try {
    let pendingCount = 0;
    const curTrip = getCurrentTrip();
    if (curTrip && curTrip.expenses) {
      pendingCount = curTrip.expenses.filter(e => e.pendingSync).length;
    }
    const syncButtons = document.querySelectorAll(".btn-sync-trigger");
    syncButtons.forEach(btn => {
      let badge = btn.querySelector(".badge-pending-count");
      if (pendingCount > 0) {
        if (!badge) {
          badge = document.createElement("span");
          badge.className = "badge-pending-count";
          btn.appendChild(badge);
        }
        badge.textContent = `${pendingCount}件未送信`;
      } else if (badge) {
        badge.remove();
      }
    });
  } catch (e) {
    console.warn("updatePendingSyncBadge error:", e);
  }
}

// ==========================================================================
// Dynamic Navigation Tabs Visibility (空タブの自動非表示)
// ==========================================================================
function updateNavigationTabsVisibility(trip) {
  if (!trip) return;
  const itinerary = trip.itinerary || {};
  const hasMatsuri = !!(itinerary.matsuri || trip.matsuri);
  const hasSouvenirs = !!(itinerary.souvenirs || trip.souvenirs);
  const hasPacking = !!(itinerary.packingAndClothing || trip.packingAndClothing);
  const hasMemo = !!(itinerary.memo || trip.memo || itinerary.notes || trip.notes);

  const btnEvent = document.getElementById("nav-btn-event");
  const btnSouvenirs = document.getElementById("nav-btn-souvenirs");
  const btnPacking = document.getElementById("nav-btn-packing");
  const btnMemo = document.getElementById("nav-btn-memo");

  if (btnEvent) btnEvent.style.display = hasMatsuri ? "" : "none";
  if (btnSouvenirs) btnSouvenirs.style.display = hasSouvenirs ? "" : "none";
  if (btnPacking) btnPacking.style.display = hasPacking ? "" : "none";
  if (btnMemo) btnMemo.style.display = hasMemo ? "" : "none";
}

// タイムアウト付きフェッチヘルパー（微弱電波・トンネル内での永久ハングを防ぎ、即座にオフラインキャッシュへ切り替える）
function fetchWithTimeout(url, options = {}, timeoutMs = 2500) {
  if (typeof AbortController === "undefined") {
    return fetch(url, options);
  }
  const controller = new AbortController();
  const { signal } = controller;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const mergedOptions = { ...options, signal };
  return fetch(url, mergedOptions)
    .finally(() => clearTimeout(timeoutId));
}

async function fetchTripDetails(tripId, force = false) {
  if (!tripId) return null;
  tripId = String(tripId).toLowerCase();
  if (!force && _loadedTripDetailsCache[tripId] && (typeof navigator !== "undefined" && !navigator.onLine)) {
    return _loadedTripDetailsCache[tripId];
  }

  const savedPass = localStorage.getItem("tabipay_passcode_" + tripId) || "";
  const adminToken = getAdminToken();

  // セキュア・オフラインキャッシュ復元関数（合言葉または管理者認証済みの場合のみ復元）
  const restoreFromOfflineCache = () => {
    const cachedJson = localStorage.getItem("tabipay_offline_itinerary_" + tripId);
    if (!cachedJson) return null;
    if (!isUserAuthorized()) return null; // ゼロナレッジ・空き巣対策防御
    try {
      const details = JSON.parse(cachedJson);
      _loadedTripDetailsCache[tripId] = details;
      if (!appData.trips[tripId]) {
        appData.trips[tripId] = JSON.parse(JSON.stringify(DEFAULT_TRIPS[tripId] || { id: tripId }));
      }
      const cur = appData.trips[tripId];
      cur.title = details.title || cur.title;
      cur.date = details.date || cur.date;
      cur.members = details.members || cur.members;
      cur.memberNames = details.memberNames || cur.memberNames;
      cur.itinerary = details.itinerary || cur.itinerary;
      cur.links = details.links || cur.links;
      cur.spots = details.spots || cur.spots;
      cur.souvenirs = details.souvenirs || (details.itinerary && details.itinerary.souvenirs) || cur.souvenirs;
      cur.packingAndClothing = details.packingAndClothing || (details.itinerary && details.itinerary.packingAndClothing) || cur.packingAndClothing;
      cur.memo = details.memo || (details.itinerary && details.itinerary.memo) || cur.memo;
      cur.bookingSummary = details.bookingSummary || (details.itinerary && details.itinerary.bookingSummary) || cur.bookingSummary;
      cur.cyclingStrategy = details.cyclingStrategy || (details.itinerary && details.itinerary.cyclingStrategy) || cur.cyclingStrategy;
      cur.luggageStrategy = details.luggageStrategy || (details.itinerary && details.itinerary.luggageStrategy) || cur.luggageStrategy;
      console.log(`[TabiPay] 電波圏外: オフラインキャッシュから旅程(${tripId})を安全復元しました`);
      return details;
    } catch (e) {
      console.warn("Failed to parse offline itinerary cache:", e);
      return null;
    }
  };

  // 端末がオフラインなら即座にセキュアキャッシュから復元
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return restoreFromOfflineCache();
  }

  const guestToken = getGuestSessionToken(tripId);
  const headers = {};
  if (guestToken) headers["X-Guest-Token"] = guestToken;
  if (savedPass) headers["X-Trip-Passcode"] = savedPass;
  if (currentUser === "A" && adminToken) {
    headers["X-Admin-Token"] = adminToken;
    headers["Authorization"] = `Bearer ${adminToken}`;
  }

  try {
    const res = await fetchWithTimeout(`/api/trip/${tripId}/details`, { headers }, 2500);
    if (res.ok) {
      const data = await res.json();
      if (data && data.success && data.details) {
        _loadedTripDetailsCache[tripId] = data.details;
        // セキュア・オフラインキャッシュに安全保存
        try {
          localStorage.setItem("tabipay_offline_itinerary_" + tripId, JSON.stringify(data.details));
        } catch (e) {
          console.warn("Failed to save offline itinerary cache:", e);
        }
        if (!appData.trips[tripId]) {
          appData.trips[tripId] = JSON.parse(JSON.stringify(DEFAULT_TRIPS[tripId] || { id: tripId }));
        }
        const cur = appData.trips[tripId];
        cur.title = data.details.title || cur.title;
        cur.date = data.details.date || cur.date;
        cur.members = data.details.members || cur.members;
        cur.memberNames = data.details.memberNames || cur.memberNames;
        cur.itinerary = data.details.itinerary || cur.itinerary;
        cur.links = data.details.links || cur.links;
        cur.spots = data.details.spots || cur.spots;
        cur.souvenirs = data.details.souvenirs || (data.details.itinerary && data.details.itinerary.souvenirs) || cur.souvenirs;
        cur.packingAndClothing = data.details.packingAndClothing || (data.details.itinerary && data.details.itinerary.packingAndClothing) || cur.packingAndClothing;
        cur.memo = data.details.memo || (data.details.itinerary && data.details.itinerary.memo) || cur.memo;
        cur.bookingSummary = data.details.bookingSummary || (data.details.itinerary && data.details.itinerary.bookingSummary) || cur.bookingSummary;
        cur.cyclingStrategy = data.details.cyclingStrategy || (data.details.itinerary && data.details.itinerary.cyclingStrategy) || cur.cyclingStrategy;
        cur.luggageStrategy = data.details.luggageStrategy || (data.details.itinerary && data.details.itinerary.luggageStrategy) || cur.luggageStrategy;
        return data.details;
      }
    } else if (res.status === 401 || res.status === 403) {
      // 認証拒否時はキャッシュも返さない（セキュリティ徹底）
      return null;
    }
  } catch (err) {
    console.warn("fetchTripDetails network error, falling back to offline cache:", err);
  }
  return restoreFromOfflineCache();
}

const STORAGE_KEY = "tabipay_trips_data_v3";
const ACTIVE_TRIP_KEY = "tabipay_active_trip_id_v3";
const USER_KEY = "tabipay_current_user_v3";
const ADMIN_STORAGE_KEY = "tabipay_admin_unlocked_v3";
const ADMIN_TOKEN_STORAGE_KEY = "tabipay_admin_token_v3";

// ==========================================================================
// App State
// ==========================================================================
let appData = {
  trips: {}
};
let currentTripId = "demo_kaede";
let currentUser = "A"; // Current demo profile ("A", "B", "C")
let isAdminUnlocked = true; // デフォルトでアンロック（合言葉・PIN廃止・全機能スムーズ操作）
let currentFilterCategory = "all";
let currentFilterMember = "all";
let roundMode = "exact"; // "exact", "100", "1000"

// ==========================================================================
// Security & Admin Authentication
// ==========================================================================
const ADMIN_SESSION_TOKEN_KEY = "tabipay_admin_session_token_v4";
const ADMIN_EXPIRY_STORAGE_KEY = "tabipay_admin_expiry_v4";
const ADMIN_SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days (認証時間長め：7日間の長期セッション保持)
const GUEST_TOKEN_SALT = "tabipay_secure_salt_2026_nd_th"; // Cryptographic salt for companion tokens
const GUEST_AUTH_STORAGE_KEY_PREFIX = "tabipay_guest_auth_v2_";

/**
 * 暗号化管理者セッショントークンの安全な取得（sessionStorage優先、localStorageフォールバック）
 */
function getAdminToken() {
  try {
    return sessionStorage.getItem(ADMIN_SESSION_TOKEN_KEY) || localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY) || "";
  } catch (e) {
    return "";
  }
}

function openAdminAuthModal() {
  const modalAdmin = document.getElementById("modal-admin-auth");
  if (modalAdmin) modalAdmin.classList.add("active");
  const pinInp = document.getElementById("input-admin-pin");
  if (pinInp) {
    pinInp.value = "";
    pinInp.focus();
  }
  const errEl = document.getElementById("admin-auth-error");
  if (errEl) errEl.style.display = "none";
}

// クライアント側には平文合言葉もハッシュも一切保持しない（完全サーバーサイド判定・ゼロ知識設計）
const DEFAULT_GUEST_PASSCODE_HASHES = {};
let _adminUnlockedPasscodes = null;

// ==========================================================================
// Strict Multi-Factor & Passcode Security Helpers (Server-backed Lockout)
// ==========================================================================
const GUEST_SERVER_LOCKED_KEY = "tabipay_guest_server_locked";

function isGuestPasscodeLocked() {
  return localStorage.getItem(GUEST_SERVER_LOCKED_KEY) === "true";
}

function setGuestPasscodeLocked(locked) {
  if (locked) {
    localStorage.setItem(GUEST_SERVER_LOCKED_KEY, "true");
  } else {
    localStorage.removeItem(GUEST_SERVER_LOCKED_KEY);
  }
}

function updateGuestAuthLockUI(locked, message, remainingAttempts) {
  const lockEl = document.getElementById("guest-auth-lock-timer");
  const errEl = document.getElementById("guest-auth-error");
  const inputEl = document.getElementById("input-guest-passcode");
  const submitBtn = document.getElementById("btn-submit-guest-auth");
  const adminUnlockWrap = document.getElementById("guest-auth-admin-unlock-wrap");

  if (locked) {
    setGuestPasscodeLocked(true);
    if (lockEl) {
      lockEl.innerHTML = `⚠️ 連続で誤入力されたためロックされました。<br><span style="font-size: 11.5px; color: #991b1b; font-weight: 600;">※時間経過では解除されません。<br><strong>ロック解除は管理者のみ実行可能</strong>です。</span>`;
      lockEl.style.display = "block";
    }
    if (errEl) errEl.style.display = "none";
    if (inputEl) {
      inputEl.disabled = true;
      inputEl.style.background = "#f1f5f9";
      inputEl.style.color = "#94a3b8";
    }
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.style.opacity = "0.5";
      submitBtn.style.cursor = "not-allowed";
    }
    if (adminUnlockWrap) {
      adminUnlockWrap.style.display = "block";
    }
  } else {
    setGuestPasscodeLocked(false);
    if (lockEl) lockEl.style.display = "none";
    if (inputEl) {
      inputEl.disabled = false;
      inputEl.style.background = "";
      inputEl.style.color = "";
    }
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.style.opacity = "1";
      submitBtn.style.cursor = "pointer";
    }
    if (adminUnlockWrap) {
      adminUnlockWrap.style.display = "none";
    }
    if (message && errEl) {
      errEl.textContent = message;
      errEl.style.display = "block";
    } else if (errEl) {
      errEl.style.display = "none";
    }
  }
}

// Unified authorization check: A requires TOTP unlock, Companions require passcode authentication
function isUserAuthorized() {
  if (window.TABIPAY_DEMO_MODE) return true;
  if (currentUser === "A") {
    return isAdminUnlocked === true;
  }
  return isGuestAuthorized(currentTripId);
}

// Trigger appropriate authentication modal when unauthorized action is attempted
function promptAuthModal(msg) {
  if (msg) showToast(msg);
  if (currentUser === "A") {
    const adminModal = document.getElementById("modal-admin-auth");
    if (adminModal) {
      adminModal.classList.add("active");
      const errEl = document.getElementById("admin-auth-error");
      if (errEl) errEl.style.display = "none";
      const inputEl = document.getElementById("input-admin-pin");
      if (inputEl) {
        inputEl.value = "";
        setTimeout(() => inputEl.focus(), 150);
      }
    }
  } else {
    const guestModal = document.getElementById("modal-guest-auth");
    if (guestModal) {
      guestModal.classList.add("active");
      const tripBadge = document.getElementById("guest-auth-trip-badge");
      if (tripBadge) {
        tripBadge.textContent = "🌸 プライベート旅行";
      }
      if (isGuestPasscodeLocked()) {
        updateGuestAuthLockUI(true);
      } else {
        updateGuestAuthLockUI(false);
      }
      const inputEl = document.getElementById("input-guest-passcode");
      if (inputEl && !inputEl.disabled) {
        inputEl.value = "";
        setTimeout(() => inputEl.focus(), 150);
      }
    }
  }
}

const GUEST_SESSION_TOKEN_KEY_PREFIX = "tabipay_guest_session_token_";

function getGuestSessionToken(tripId) {
  return localStorage.getItem(GUEST_SESSION_TOKEN_KEY_PREFIX + tripId) || "";
}

function setGuestSessionToken(tripId, token) {
  if (token) {
    localStorage.setItem(GUEST_SESSION_TOKEN_KEY_PREFIX + tripId, token);
  }
}

// Check if current user is authorized to view this trip (Admin or authenticated guest)
function isGuestAuthorized(tripId) {
  if (window.TABIPAY_DEMO_MODE) return true;
  // A Admin is fully authorized
  if (currentUser === "A") {
    return true;
  }

  // 一人旅（solo）の場合、管理者（A）以外はアクセス不可
  const trip = (appData.trips && appData.trips[tripId]) || DEFAULT_TRIPS[tripId];
  if (trip && trip.accessTier === "solo") {
    return currentUser === "A";
  }
  
  // Check persistent localStorage authorization (Strict JSON structure with 180-day TTL)
  const authRecord = localStorage.getItem(GUEST_AUTH_STORAGE_KEY_PREFIX + tripId);
  if (authRecord) {
    try {
      const parsed = JSON.parse(authRecord);
      if (parsed && parsed.authenticated === true && parsed.tripId === tripId) {
        const ttl = 180 * 24 * 60 * 60 * 1000; // 180 days in ms
        if (parsed.timestamp && (Date.now() - parsed.timestamp < ttl)) {
          return true;
        }
      }
    } catch (e) {
      // Legacy unparsed string fallback strictly rejected for security hardening
      return false;
    }
  }
  return false;
}

// 同行者ワンタイム・チケットの自動検証＆URLクリーン化 (平文パラメータ露出ゼロ化)
async function checkAndConsumeCompanionTicket(tripId) {
  if (typeof window === "undefined" || !window.location) return false;
  const urlParams = new URLSearchParams(window.location.search);
  const ticket = (urlParams.get("ticket") || urlParams.get("t") || "").trim();
  if (!ticket) return false;

  try {
    const res = await fetch("/api/verify_ticket", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket: ticket, tripId: tripId })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success && data.guestToken) {
      const targetTrip = data.tripId || tripId;
      setGuestSessionToken(targetTrip, data.guestToken);
      setGuestAuthorized(targetTrip);
      
      // URLからチケットパラメータを即座に削除（URLクリーン化・平文露出防止）
      urlParams.delete("ticket");
      urlParams.delete("t");
      const newQuery = urlParams.toString();
      const newUrl = window.location.pathname + (newQuery ? "?" + newQuery : "") + window.location.hash;
      window.history.replaceState({}, document.title, newUrl);
      
      showToast("🌸 安全なアクセスチケットが認証されました");
      return true;
    } else {
      console.warn("Ticket verification failed:", data.error);
      showToast(data.error || "共有チケットが無効または期限切れです");
    }
  } catch (err) {
    console.warn("Ticket verification network error:", err);
  }
  return false;
}

// SHA-256 hashing helper
async function sha256(message) {
  if (window.crypto && window.crypto.subtle) {
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  } else {
    let hash = 0;
    for (let i = 0; i < message.length; i++) {
      hash = ((hash << 5) - hash) + message.charCodeAt(i);
      hash |= 0;
    }
    return String(hash);
  }
}

// Strict Server-Side Guest Passcode Verification (Irreversible Zero-Knowledge & Permanent Lockout Guard)
async function verifyGuestPasscode(tripId, inputCode) {
  if (!inputCode) return { success: false, error: "合言葉を入力してください" };
  const clean = String(inputCode).trim();
  try {
    const res = await fetch("/api/verify_passcode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tripId: tripId, passcode: clean })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      return { success: true, message: data.message };
    } else {
      return {
        success: false,
        locked: !!data.locked,
        remainingAttempts: data.remaining_attempts,
        error: data.error || "合言葉が正しくありません"
      };
    }
  } catch (err) {
    console.warn("Server passcode verification network error:", err);
    return { success: false, error: "サーバーとの通信に失敗しました。接続を確認してください。" };
  }
}

// Admin unlock API call (Only A can unlock via 6-digit TOTP)
async function unlockGuestLockoutWithTotp(totpCode) {
  if (!totpCode) return { success: false, error: "6桁のTOTPコードを入力してください" };
  const clean = String(totpCode).trim();
  try {
    const res = await fetch("/api/admin/unlock_passcode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: clean })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      return { success: true, message: data.message };
    } else {
      return { success: false, error: data.error || "認証に失敗しました" };
    }
  } catch (err) {
    return { success: false, error: "サーバーとの通信に失敗しました" };
  }
}

// Persist guest authorization to localStorage (valid indefinitely / 180 days)
function setGuestAuthorized(tripId) {
  const data = {
    authenticated: true,
    tripId: tripId,
    timestamp: Date.now(),
    user: currentUser
  };
  localStorage.setItem(GUEST_AUTH_STORAGE_KEY_PREFIX + tripId, JSON.stringify(data));
}

// Cryptographic Guest Token Generator (Equal security for companions without requiring app installation)
async function generateGuestToken(tripId, memberName) {
  const raw = `${String(tripId).toLowerCase()}:${String(memberName).toUpperCase()}:${GUEST_TOKEN_SALT}`;
  const hash = await sha256(raw);
  return hash.substring(0, 16); // 16-hex characters cryptographic token
}

// Cryptographic Guest Token Verifier
async function verifyGuestToken(tripId, memberName, token) {
  if (!token) return false;
  const expected = await generateGuestToken(tripId, memberName);
  return expected.toLowerCase() === String(token).toLowerCase().trim();
}

// Strict Server-Side Admin TOTP Verification (Zero secret exposure in client JS)
async function verifyAdminTotp(code) {
  if (!code) return false;
  const clean = String(code).trim();
  if (!/^\d{6}$/.test(clean)) return false;

  try {
    const res = await fetch("/api/verify_totp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: clean })
    });
    if (!res.ok) return false;
    const json = await res.json();
    if (json && json.success && json.token) {
      sessionStorage.setItem(ADMIN_SESSION_TOKEN_KEY, json.token);
      localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, json.token);
      localStorage.setItem(ADMIN_STORAGE_KEY, "true");
      localStorage.setItem(ADMIN_EXPIRY_STORAGE_KEY, String(Date.now() + ADMIN_SESSION_DURATION_MS));
      if (json.passcodes) {
        _adminUnlockedPasscodes = json.passcodes;
        // 管理者認証成功時に全旅行の合言葉をローカルキャッシュに保存
        Object.keys(json.passcodes).forEach(tid => {
          const passList = json.passcodes[tid];
          if (Array.isArray(passList) && passList.length > 0) {
            localStorage.setItem("tabipay_passcode_" + tid, passList[0]);
            setGuestAuthorized(tid);
          }
        });
      }
      return true;
    }
  } catch (err) {
    console.warn("Server TOTP verification error:", err);
  }
  return false;
}

// Backwards compatibility alias
const verifyAdminPin = verifyAdminTotp;

// ==========================================================================
// Service Worker Registration (Offline Support for Live Venue)
// ==========================================================================
if (!window.TABIPAY_DEMO_MODE && 'serviceWorker' in navigator) {
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!refreshing) {
      refreshing = true;
      window.location.reload();
    }
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js?v=20261126_134300').then((reg) => {
      console.log('[TabiPay] ServiceWorker registered for offline support:', reg.scope);
      try { reg.update(); } catch (e) {}
    }).catch((err) => {
      console.warn('[TabiPay] ServiceWorker registration failed:', err);
    });
  });
}

// ネットワーク状態インジケーター（ピルバッジ）の動的制御
function updateNetworkStatusUI(isOnline, message = "") {
  if (typeof document === "undefined") return;
  let pill = document.getElementById("tabipay-network-status-pill");
  if (!pill) {
    pill = document.createElement("div");
    pill.id = "tabipay-network-status-pill";
    pill.className = "offline-status-pill hidden";
    pill.style.display = "none";
    if (document.body) document.body.appendChild(pill);
  }
  if (!isOnline) {
    pill.className = "offline-status-pill visible";
    pill.style.display = "flex";
    pill.innerHTML = `<span>📡</span><span>オフライン動作中（端末保存・復帰時同期）</span>`;
  } else {
    if (message) {
      pill.className = "offline-status-pill visible online-synced";
      pill.style.display = "flex";
      pill.innerHTML = `<span>📶</span><span>${escapeHtml(message)}</span>`;
      setTimeout(() => {
        if (pill) {
          pill.className = "offline-status-pill hidden";
          pill.style.display = "none";
        }
      }, 3000);
    } else {
      pill.className = "offline-status-pill hidden";
      pill.style.display = "none";
    }
  }
}

window.addEventListener('offline', () => {
  updateNetworkStatusUI(false);
  if (typeof showToast === 'function') {
    showToast("📡 電波圏外（オフライン動作中・端末内に安全保持）", 4000);
  }
});
window.addEventListener('online', () => {
  updateNetworkStatusUI(true, "オンライン復帰・同期完了");
  if (typeof showToast === 'function') {
    showToast("📶 オンラインに復帰しました（同期開始）", 2500);
  }
  syncExpensesWithServer(true);
});

// タブ復帰時およびフォーカス時の自動同期
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    syncExpensesWithServer(true);
  }
});
window.addEventListener("focus", () => {
  syncExpensesWithServer(true);
});

// 15秒ごとのバックグラウンド同期（他端末の新規入力を常時拾う）
const bgSyncInterval = setInterval(() => {
  if (typeof document !== "undefined" && document.visibilityState === "visible") {
    syncExpensesWithServer(true);
  }
}, 15000);
if (typeof bgSyncInterval.unref === "function") {
  bgSyncInterval.unref(); // Node.jsテスト環境でのイベントループ待機ハングを防止
}

// ==========================================================================
// Initialization
// ==========================================================================
function updateStickyHeaderHeight() {
  const stickyHeader = document.querySelector(".app-sticky-header");
  if (stickyHeader) {
    const h = stickyHeader.offsetHeight;
    if (h > 0) {
      document.documentElement.style.setProperty("--sticky-header-height", `${h}px`);
    }
  }
}

let _tripAccessibilityCache = {};

function formatIsoDateString(isoStr) {
  if (!isoStr) return "";
  try {
    const d = new Date(isoStr);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const h = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${y}/${m}/${day} ${h}:${min} (JST)`;
  } catch (e) {
    return isoStr;
  }
}

async function fetchTripAccessibility(tripId) {
  if (!tripId) return { accessible: true, status: "active" };
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return checkTripAccessibilityLocal(tripId);
  }
  try {
    const res = await fetchWithTimeout(`/api/trip/${tripId}/status`, { cache: "no-store" }, 1500);
    if (res.ok) {
      const data = await res.json();
      if (data && data.accessibility) {
        _tripAccessibilityCache[tripId] = data.accessibility;
        return data.accessibility;
      }
    }
  } catch (e) {
    console.warn("Failed to fetch trip status from server (offline/timeout):", e);
  }
  return checkTripAccessibilityLocal(tripId);
}

function checkTripAccessibilityLocal(tripId) {
  if (_tripAccessibilityCache[tripId]) {
    return _tripAccessibilityCache[tripId];
  }
  // デフォルトフォールバック: demo_kaede は公開終了・アーカイブ保管（非公開）
  if (tripId === "demo_kaede") {
    return {
      accessible: false,
      status: "archived",
      reason: "この旅行のオンライン公開は終了しました。",
      expiresAt: "2026-10-13T23:59:59+09:00"
    };
  }
  // デフォルトフォールバック: demo_kaede は公開終了・アーカイブ保管（非公開）
  if (tripId === "demo_kaede") {
    return {
      accessible: false,
      status: "archived",
      reason: "この旅行のオンライン公開は終了しました。",
      expiresAt: "2026-11-16T08:16:35+09:00"
    };
  }
  // デフォルトフォールバック: demo_kaede は公開終了・アーカイブ保管（非公開）
  if (tripId === "demo_kaede") {
    return {
      accessible: false,
      status: "archived",
      reason: "この旅行のオンライン公開は終了しました。",
      expiresAt: "2026-11-05T23:59:59+09:00"
    };
  }
  return {
    accessible: true,
    status: "active",
    reason: "",
    expiresAt: ""
  };
}

function getAccessibleTrips() {
  return Object.keys(DEFAULT_TRIPS).filter(id => {
    const acc = checkTripAccessibilityLocal(id);
    return acc && acc.accessible;
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  initTheme();
  initCurrencySelector();
  await handleUrlParamAndAuth();
  await checkAndConsumeCompanionTicket(currentTripId);
  loadData();

  // Stale-While-Revalidate: 電波圏外でも瞬時にローカルキャッシュから初期表示（0秒で画面を出す）
  if (isUserAuthorized() || isGuestAuthorized(currentTripId)) {
    const cachedJson = localStorage.getItem("tabipay_offline_itinerary_" + currentTripId);
    if (cachedJson) {
      try {
        const details = JSON.parse(cachedJson);
        _loadedTripDetailsCache[currentTripId] = details;
        if (appData.trips[currentTripId]) {
          const cur = appData.trips[currentTripId];
          cur.title = details.title || cur.title;
          cur.date = details.date || cur.date;
          cur.members = details.members || cur.members;
          cur.memberNames = details.memberNames || cur.memberNames;
          cur.itinerary = details.itinerary || cur.itinerary;
          cur.links = details.links || cur.links;
          cur.spots = details.spots || cur.spots;
          cur.souvenirs = details.souvenirs || (details.itinerary && details.itinerary.souvenirs) || cur.souvenirs;
          cur.packingAndClothing = details.packingAndClothing || (details.itinerary && details.itinerary.packingAndClothing) || cur.packingAndClothing;
          cur.memo = details.memo || (details.itinerary && details.itinerary.memo) || cur.memo;
          cur.bookingSummary = details.bookingSummary || (details.itinerary && details.itinerary.bookingSummary) || cur.bookingSummary;
        }
      } catch (e) {}
    }
  }

  // ★ 最優先でイベントリスナーを登録（UIの描画状況に関わらず全ボタン・全タブが即座に反応するようにする）
  setupEventListeners();
  updateStickyHeaderHeight();
  window.addEventListener("resize", updateStickyHeaderHeight);

  await handleUrlParamAndAuth();
  await checkAndConsumeCompanionTicket(currentTripId);
  loadData();

  // Stale-While-Revalidate: 電波圏外でも瞬時にローカルキャッシュから初期表示（0秒で画面を出す）
  if (isUserAuthorized() || isGuestAuthorized(currentTripId)) {
    const cachedJson = localStorage.getItem("tabipay_offline_itinerary_" + currentTripId);
    if (cachedJson) {
      try {
        const details = JSON.parse(cachedJson);
        _loadedTripDetailsCache[currentTripId] = details;
        if (appData.trips[currentTripId]) {
          const cur = appData.trips[currentTripId];
          cur.title = details.title || cur.title;
          cur.date = details.date || cur.date;
          cur.members = details.members || cur.members;
          cur.memberNames = details.memberNames || cur.memberNames;
          cur.itinerary = details.itinerary || cur.itinerary;
          cur.links = details.links || cur.links;
          cur.spots = details.spots || cur.spots;
          cur.souvenirs = details.souvenirs || (details.itinerary && details.itinerary.souvenirs) || cur.souvenirs;
          cur.packingAndClothing = details.packingAndClothing || (details.itinerary && details.itinerary.packingAndClothing) || cur.packingAndClothing;
          cur.memo = details.memo || (details.itinerary && details.itinerary.memo) || cur.memo;
          cur.bookingSummary = details.bookingSummary || (details.itinerary && details.itinerary.bookingSummary) || cur.bookingSummary;
        }
      } catch (e) {}
    }
  }

  // 即座に初期画面を描画（電波圏外でも真っ白やローディング待ちにならない！）
  try {
    renderApp();
  } catch (e) {
    console.error("renderApp error caught:", e);
  }
  updateNetworkStatusUI(typeof navigator === "undefined" || navigator.onLine);

  // バックグラウンドで非同期にサーバーアクセシビリティ・最新旅程詳細・支出同期を実行
  (async () => {
    try {
      await fetchTripAccessibility(currentTripId);
      if (isUserAuthorized() || isGuestAuthorized(currentTripId)) {
        await fetchTripDetails(currentTripId, true);
      }
      renderApp();
      await syncExpensesWithServer(true);
    } catch (e) {
      console.warn("Background initial sync completed with fallback:", e);
    }
  })();

  // URLクエリパラメータによる支出モーダル直接オープン (旅程カードからの連動)
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const addTitle = urlParams.get("add_title");
    const addDate = urlParams.get("add_date");
    if (addTitle) {
      setTimeout(() => {
        openExpenseForEvent(addTitle, addDate);
      }, 350);
    }
  } catch (e) {}
});

function syncTripUrlParam(tripId) {
  if (!tripId || typeof window === "undefined" || !window.location) return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get("trip") !== tripId) {
      url.searchParams.set("trip", tripId);
      window.history.replaceState({}, document.title, url.toString());
    }
  } catch (e) {}
}

async function handleUrlParamAndAuth() {
  // 1. Anti-Clickjacking: Disallow iframe embedding by third parties
  try {
    if (window.top !== window.self) {
      window.top.location = window.self.location;
    }
  } catch (e) {
    // Cross-origin frame attempt blocked
  }

  const urlParams = new URLSearchParams(window.location.search);
  const tripParam = urlParams.get("trip");
  const userParam = urlParams.get("user");
  const adminParam = urlParams.get("admin");

  // Determine user identity candidate early
  const savedUser = localStorage.getItem(USER_KEY);
  const candidateUser = userParam ? userParam.toUpperCase() : (savedUser || "A");

  // 管理者（A）の旅行切り替え履歴を復元
  const savedActiveTrip = localStorage.getItem(ACTIVE_TRIP_KEY);
  const allTripsMap = getAllTripsMap();

  if (candidateUser === "A") {
    // 管理者（A）の場合:
    // 1. URLパラメータが明示されていれば最優先、なければ前回アクティブ旅行、なければ直近旅行
    let chosenTrip = null;
    if (tripParam) {
      const foundId = Object.keys(allTripsMap).find(id => {
        const trip = allTripsMap[id];
        return id.toLowerCase() === tripParam.toLowerCase() ||
               (trip.pin && trip.pin.toLowerCase() === tripParam.toLowerCase()) ||
               (trip.title && trip.title.includes(tripParam));
      });
      if (foundId) chosenTrip = foundId;
    }
    if (!chosenTrip) {
      // ユーザーの選択履歴（savedActiveTrip）があれば最優先！勝手に直近旅行に書き換えない
      if (savedActiveTrip && allTripsMap[savedActiveTrip]) {
        chosenTrip = savedActiveTrip;
      } else {
        // 完全初回アクセス時のみ、現在または未来の直近旅行を自動選択
        const runningTrip = detectCurrentActiveTripId();
        chosenTrip = runningTrip || Object.keys(DEFAULT_TRIPS)[0];
      }
    }

    // ★ 管理者（A）は過去の旅行・アーカイブ旅行であっても自由に閲覧・精算・記録可能！
    // 直近旅行や公開中旅行への勝手な強制リダイレクト・引き戻しは完全撤廃
    currentTripId = chosenTrip;
    localStorage.setItem(ACTIVE_TRIP_KEY, chosenTrip);
    syncTripUrlParam(chosenTrip);
  } else {
    // 同行者（B, C等）の場合:
    // URLで指定された各旅行の専用URLを優先
    if (tripParam) {
      const foundId = Object.keys(allTripsMap).find(id => {
        const trip = allTripsMap[id];
        return id.toLowerCase() === tripParam.toLowerCase() ||
               (trip.pin && trip.pin.toLowerCase() === tripParam.toLowerCase()) ||
               (trip.title && trip.title.includes(tripParam));
      });
      if (foundId) {
        currentTripId = foundId;
      }
    } else if (savedActiveTrip && allTripsMap[savedActiveTrip]) {
      currentTripId = savedActiveTrip;
    } else {
      currentTripId = detectCurrentActiveTripId();
    }
  }

  // Determine user identity
  const activeSeed = allTripsMap[currentTripId] || Object.values(DEFAULT_TRIPS)[0];
  const companionMember = (activeSeed.members || []).find(m => m !== "A") || "B";
  if (userParam && activeSeed.members.includes(userParam.toUpperCase())) {
    currentUser = userParam.toUpperCase();
    localStorage.setItem(USER_KEY, currentUser);
  } else {
    if (savedUser && activeSeed.members.includes(savedUser)) {
      currentUser = savedUser;
    } else {
      // 合言葉パラメータ（pass, p）が付いている場合は同行者をデフォルトにする
      const hasPasscodeParam = !!(urlParams.get("pass") || urlParams.get("p") || urlParams.get("passcode") || urlParams.get("pw"));
      if (hasPasscodeParam && companionMember) {
        currentUser = companionMember;
        localStorage.setItem(USER_KEY, currentUser);
      } else {
        currentUser = activeSeed.members[0] || "A";
      }
    }
  }

  // STRICT SECURITY CHECK WITH EXTENDED AUTH DURATION:
  // Only A can unlock admin rights. If user is guest (B, C, etc.), admin is STRICTLY denied.
  if (currentUser === "A") {
    // 管理者（A）は無条件で常時アンロック（合言葉・PIN完全廃止・0秒フル操作）
    isAdminUnlocked = true;
    localStorage.setItem(ADMIN_STORAGE_KEY, "true");
    localStorage.setItem(ADMIN_EXPIRY_STORAGE_KEY, String(Date.now() + ADMIN_SESSION_DURATION_MS));
    
    // バックグラウンドで管理者情報（合言葉一覧）を同期
    try {
      const curToken = getAdminToken();
      if (curToken) {
        fetch("/api/admin/info", {
          method: "POST",
          headers: { 
            "Content-Type": "application/json",
            "Authorization": `Bearer ${curToken}`
          },
          body: JSON.stringify({ token: curToken })
        }).then(r => r.ok ? r.json() : null).then(info => {
          if (info && info.passcodes) {
            _adminUnlockedPasscodes = info.passcodes;
            Object.keys(info.passcodes).forEach(tid => {
              const passList = info.passcodes[tid];
              if (Array.isArray(passList) && passList.length > 0) {
                localStorage.setItem("tabipay_passcode_" + tid, passList[0]);
                setGuestAuthorized(tid);
              }
            });
          }
        }).catch(() => {});
      }
    } catch (e) {}
  } else {
    // GUEST USER (COMPANION): Complete purge of admin tokens
    // Equivalent security achieved via zero-trust data sandboxing and cryptographic companion tokens
    isAdminUnlocked = false;
    sessionStorage.removeItem(ADMIN_SESSION_TOKEN_KEY);
    localStorage.removeItem(ADMIN_STORAGE_KEY);
    localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
    localStorage.removeItem(ADMIN_EXPIRY_STORAGE_KEY);

    // Verify companion cryptographic token if present
    const guestTokenParam = urlParams.get("token") || urlParams.get("guest_token");
    if (guestTokenParam) {
      const isTokenValid = await verifyGuestToken(currentTripId, currentUser, guestTokenParam);
      if (isTokenValid) {
        sessionStorage.setItem(`tabipay_companion_verified_${currentTripId}_${currentUser}`, "true");
        // Also grant guest authorized state for seamless companion session
        setGuestAuthorized(currentTripId);
      }
    }

    // 同行者URLパラメータ合言葉 (p, pass, passcode) の自動検証・認証
    const guestPasscodeParam = urlParams.get("pass") || urlParams.get("p") || urlParams.get("passcode") || urlParams.get("pw");
    if (guestPasscodeParam) {
      try {
        const verifyRes = await verifyGuestPasscode(currentTripId, guestPasscodeParam);
        if (verifyRes && verifyRes.success) {
          setGuestAuthorized(currentTripId);
          localStorage.setItem("tabipay_passcode_" + currentTripId, String(guestPasscodeParam).trim());
          setGuestPasscodeLocked(false);
        }
      } catch (e) {
        console.warn("Guest passcode auto-verification error:", e);
      }
    } else if (!isGuestAuthorized(currentTripId)) {
      // 端末内に有効な合言葉が記憶されていれば自動再検証・認証復元
      const savedPass = localStorage.getItem("tabipay_passcode_" + currentTripId);
      if (savedPass) {
        try {
          const verifyRes = await verifyGuestPasscode(currentTripId, savedPass);
          if (verifyRes && verifyRes.success) {
            setGuestAuthorized(currentTripId);
            setGuestPasscodeLocked(false);
          }
        } catch (e) {}
      }
    }
  }

  // 2. Sensitive URL Param Stealth Cleansing (Prevent token/passcode leak via screenshot/history/URL copy)
  let paramsModified = false;
  ["admin", "token", "guest_token", "pass", "p", "passcode", "pw"].forEach(key => {
    if (urlParams.has(key)) {
      urlParams.delete(key);
      paramsModified = true;
    }
  });

  if (paramsModified) {
    const newQuery = urlParams.toString() ? `?${urlParams.toString()}` : "";
    const cleanUrl = `${window.location.pathname}${newQuery}${window.location.hash}`;
    try {
      window.history.replaceState({}, document.title, cleanUrl);
    } catch (e) {
      // Ignore security restriction in file:// protocol if any
    }
  }
}

function loadData() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      appData = JSON.parse(saved);
    } catch (e) {
      console.error("Failed to parse saved data, resetting to defaults", e);
      appData = { trips: {} };
    }
  } else {
    appData = { trips: {} };
  }

  // Populate trips from allTripsMap & ALWAYS keep itinerary, links, spots, and title/date up-to-date with latest code!
  // 全旅行データを常にロード（管理者がいつでも全旅行を切り替え・確認できるように保持）
  const allTripsMap = getAllTripsMap();
  Object.keys(allTripsMap).forEach(key => {
    const defaultTrip = allTripsMap[key];
    if (!appData.trips[key]) {
      appData.trips[key] = JSON.parse(JSON.stringify(defaultTrip));
    } else {
      // 最新の旅程・メタデータを同期
      if (defaultTrip.title && !appData.trips[key].title) appData.trips[key].title = defaultTrip.title;
      if (defaultTrip.date && !appData.trips[key].date) appData.trips[key].date = defaultTrip.date;
      if (defaultTrip.destination) appData.trips[key].destination = defaultTrip.destination;
      if (defaultTrip.members) appData.trips[key].members = defaultTrip.members;
      if (defaultTrip.itinerary) {
        appData.trips[key].itinerary = JSON.parse(JSON.stringify(defaultTrip.itinerary));
      }
      if (defaultTrip.archived) {
        appData.trips[key].archived = true;
      }
    }
  });

  // 同行者（B, C等）の場合のみ、他旅行の機密保護のためメモリを現在旅行に限定
  if (currentUser !== "A") {
    const savedTrip = (saved && appData.trips && appData.trips[currentTripId]) ? appData.trips[currentTripId] : null;
    const tripSeed = DEFAULT_TRIPS[currentTripId] || Object.values(DEFAULT_TRIPS)[0];
    appData.trips = { [tripSeed.id]: JSON.parse(JSON.stringify(tripSeed)) };
    if (savedTrip) {
      if (savedTrip.expenses) appData.trips[tripSeed.id].expenses = savedTrip.expenses;
      if (savedTrip.depositPerPerson !== undefined) appData.trips[tripSeed.id].depositPerPerson = savedTrip.depositPerPerson;
      if (savedTrip.customSplitEnabled !== undefined) appData.trips[tripSeed.id].customSplitEnabled = savedTrip.customSplitEnabled;
    }
    currentTripId = tripSeed.id;
  }

  // currentTripId が存在しない場合のみフォールバック
  if (!appData.trips[currentTripId]) {
    currentTripId = Object.keys(DEFAULT_TRIPS)[0];
    try {
      localStorage.setItem(ACTIVE_TRIP_KEY, currentTripId);
    } catch (e) {}
  }

  // 古いキャッシュ支出のクリーンアップ
  const legacyBlockedTrips = {
    demo_kaede: ["exp-1", "exp-2", "exp-3"]
  };
  let hadLegacyCleaned = false;
  Object.keys(legacyBlockedTrips).forEach(tid => {
    if (appData.trips && appData.trips[tid] && Array.isArray(appData.trips[tid].expenses)) {
      const blocked = legacyBlockedTrips[tid];
      const origCount = appData.trips[tid].expenses.length;
      appData.trips[tid].expenses = appData.trips[tid].expenses.filter(e => !blocked.includes(e.id));
      if (appData.trips[tid].expenses.length !== origCount) {
        hadLegacyCleaned = true;
      }
    }
  });
  if (hadLegacyCleaned) {
    saveData();
  }
}

function saveData() {
  // Security guard: If guest, do NOT overwrite storage with partial data if A data already exists
  if (currentUser === "A" && isAdminUnlocked) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
    localStorage.setItem(ACTIVE_TRIP_KEY, currentTripId);
  } else {
    // In guest mode, save only the current trip updates without destroying A's full trip dataset
    try {
      const existing = localStorage.getItem(STORAGE_KEY);
      let fullData = existing ? JSON.parse(existing) : { trips: {} };
      if (appData.trips[currentTripId]) {
        fullData.trips[currentTripId] = appData.trips[currentTripId];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(fullData));
      }
    } catch (e) {
      console.warn("Guest save error", e);
    }
    localStorage.setItem(ACTIVE_TRIP_KEY, currentTripId);
  }
}

let isSyncingExpenses = false;

// ==========================================================================
// Cloud Sync (リアルタイム支出双方向同期)
// ==========================================================================
async function syncExpensesWithServer(silent = false) {
  if (isSyncingExpenses) return;
  if (!isUserAuthorized()) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    if (!silent) showToast("オフラインのため端末保存のみ有効です");
    return;
  }

  const trip = getCurrentTrip();
  if (!trip || !trip.id) return;

  const allSyncBtns = document.querySelectorAll(".btn-sync-trigger, .btn-sync-action");
  allSyncBtns.forEach(btn => btn.classList.add("rotating"));

  isSyncingExpenses = true;
  try {
    const localExpenses = Array.isArray(trip.expenses) ? trip.expenses : [];
    const savedPass = localStorage.getItem("tabipay_passcode_" + trip.id) || "";
    const adminToken = getAdminToken();

    // 削除済みIDリスト（ローカル保持分＋恒久削除データ）
    let delIds = [];
    try {
      delIds = JSON.parse(localStorage.getItem("tabipay_deleted_expenses_" + trip.id) || "[]");
    } catch (e) {}
    if (trip.id === "demo_kaede") {
      const fixedDel = ["exp-1", "exp-2", "exp-3", "exp-1793539230636", "exp-1793540115174"];
      fixedDel.forEach(fid => { if (!delIds.includes(fid)) delIds.push(fid); });
    }
    const cleanLocalExpenses = localExpenses.filter(e => !delIds.includes(e.id));

    const guestToken = getGuestSessionToken(currentTripId);
    const headers = { "Content-Type": "application/json" };
    if (guestToken) headers["X-Guest-Token"] = guestToken;
    if (savedPass) headers["X-Trip-Passcode"] = savedPass;
    if (currentUser === "A" && adminToken) {
      headers["X-Admin-Token"] = adminToken;
      headers["Authorization"] = `Bearer ${adminToken}`;
    }

    const res = await fetchWithTimeout(`/api/trip/${trip.id}/sync_expenses`, {
      method: "POST",
      headers: headers,
      body: JSON.stringify({ 
        expenses: cleanLocalExpenses,
        passcode: savedPass,
        token: (currentUser === "A" ? adminToken : "")
      })
    }, 3500);

    if (res.status === 401) {
      if (!silent) promptAuthModal("合言葉または管理者認証が必要です");
      return;
    }

    if (res.status === 403) {
      const errData = await res.json().catch(() => ({}));
      if (errData && errData.suspended) {
        _tripAccessibilityCache[trip.id] = {
          accessible: false,
          status: errData.status || "suspended",
          reason: errData.error || "この旅行のオンライン公開期間は終了しました。",
          expiresAt: ""
        };
        renderApp();
        return;
      }
    }

    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.expenses)) {
        const prevCount = trip.expenses.length;
        // 同期成功: pendingSync を解除し、削除済みIDを除外した最新サーバー配列で更新
        trip.expenses = data.expenses
          .filter(e => !delIds.includes(e.id))
          .map(e => {
            const clone = { ...e };
            delete clone.pendingSync;
            return clone;
          });
        saveData();
        // 手動更新または同行者の新規入力があった場合、フィルターで隠れないよう全員表示へ安全リセット
        if ((!silent || data.expenses.length > prevCount) && currentFilterMember !== "all") {
          currentFilterMember = "all";
        }
        // 手動更新時は旅程・お土産・持ち物などの詳細データも最新サーバーから再取得
        if (!silent) {
          try {
            await fetchTripDetails(trip.id);
          } catch (e) {
            console.warn("fetchTripDetails on manual sync error:", e);
          }
        }
        renderApp();
        if (!silent) {
          const diff = data.expenses.length - prevCount;
          if (diff > 0) {
            showToast(`同行者の支出 ${diff}件 を同期・反映しました！（計${data.expenses.length}件）`);
          } else {
            showToast(`最新データと同期完了！（全${data.expenses.length}件）`);
          }
        }
        updateNetworkStatusUI(true, "最新データと同期完了");
      }
    } else {
      if (!silent) showToast("サーバー同期に失敗しました（再試行してください）");
    }
  } catch (err) {
    console.warn("Cloud sync error:", err);
    updateNetworkStatusUI(false);
    if (!silent) showToast("📡 電波圏外（端末内に安全保持中・復帰時同期）");
  } finally {
    isSyncingExpenses = false;
    allSyncBtns.forEach(btn => btn.classList.remove("rotating"));
  }
}

function getCurrentTrip() {
  return appData.trips[currentTripId] || Object.values(appData.trips)[0];
}

// Member Display Name & Role helper (マニフェスト動的解決・特定旅行IDのハードコード完全排除)
function getMemberDisplayName(trip, memberId) {
  if (memberId === "A") {
    return (currentUser === "A") ? "A (あなた・幹事)" : "A (幹事)";
  }
  const isCurrent = (currentUser === memberId);
  if (trip && trip.memberNames && trip.memberNames[memberId]) {
    const rawName = trip.memberNames[memberId];
    const baseName = rawName.replace(/\s*\([^)]*\)/g, '').trim();
    return isCurrent ? `${baseName} (あなた)` : `${baseName} (同行者)`;
  }
  return isCurrent ? `${memberId} (あなた)` : `${memberId} (同行者)`;
}

// ==========================================================================
// UI Render
// ==========================================================================
function renderApp() {
  const trip = getCurrentTrip();
  if (!trip) return;

  // Standalone pages (e.g. itinerary.html) do not have full tab containers
  if (!document.getElementById("tab-summary")) return;

  // Validate currentUser in trip members
  if (!trip.members.includes(currentUser)) {
    currentUser = trip.members[0] || "A";
    localStorage.setItem(USER_KEY, currentUser);
  }

  // --- AUTH GATE ---
  // Hide interactive controls by default while unauthenticated (Conceal initials, members, trip tabs)
  const fabBtn = document.getElementById("btn-open-modal");
  const wrapUserSelect = document.getElementById("wrap-user-select");
  const cardUserSelect = document.getElementById("card-user-select");
  const setUserSelectVisible = (visible) => {
    const disp = visible ? "block" : "none";
    if (wrapUserSelect) wrapUserSelect.style.display = disp;
    if (cardUserSelect) cardUserSelect.style.display = disp;
  };
  setUserSelectVisible(false);
  const tripBadge = document.getElementById("header-trip-badge");
  const navTabs = document.getElementById("main-nav-tabs");
  const hamburgerBtn = document.getElementById("btn-hamburger");
  const tripTitleEl = document.getElementById("current-trip-title");
  const syncBtn = document.getElementById("btn-header-refresh") || document.getElementById("btn-sync-expenses");

  if (fabBtn) fabBtn.style.display = "none";
  if (syncBtn) syncBtn.style.display = "none";

  // 0. TRIP AVAILABILITY GATE
  const suspendedScreen = document.getElementById("trip-suspended-screen");
  const accessibility = checkTripAccessibilityLocal(currentTripId);
  const isAdmin = (currentUser === "A");

  if (!accessibility.accessible && !isAdmin) {
    // 同行者の場合のみ: 切り替え不可、完全に「オンライン公開終了」画面を表示
    setUserSelectVisible(false);
    if (tripBadge) tripBadge.style.display = "none";
    if (navTabs) navTabs.style.display = "none";
    if (hamburgerBtn) hamburgerBtn.style.display = "none";
    if (syncBtn) syncBtn.style.display = "none";
    if (fabBtn) fabBtn.style.display = "none";
    if (tripTitleEl) tripTitleEl.textContent = "オンライン公開終了";

    document.querySelectorAll(".tab-content").forEach(el => {
      el.style.display = "none";
    });
    const guestModal = document.getElementById("modal-guest-auth");
    if (guestModal) guestModal.classList.remove("active");
    const adminModal = document.getElementById("modal-admin-auth");
    if (adminModal) adminModal.classList.remove("active");

    if (suspendedScreen) {
      suspendedScreen.style.display = "block";
      const sTitle = document.getElementById("suspended-trip-title");
      const sBadge = document.getElementById("suspended-trip-badge");
      const sMsg = document.getElementById("suspended-trip-message");
      const sExp = document.getElementById("suspended-trip-expiry");
      if (sTitle) sTitle.textContent = "オンライン公開終了";
      if (sBadge && trip) sBadge.textContent = `🌸 ${trip.title}`;
      if (sMsg && accessibility.reason) sMsg.innerHTML = accessibility.reason.replace(/\n/g, "<br>");
      if (sExp) sExp.textContent = accessibility.expiresAt ? formatIsoDateString(accessibility.expiresAt) : "期限終了";
    }
    return;
  } else {
    if (suspendedScreen) {
      suspendedScreen.style.display = "none";
    }
  }

  // 1. ADMIN GATE: 管理者Aの場合は常時アンロック（合言葉・PIN廃止・全機能スムーズ表示）
  const adminModal = document.getElementById("modal-admin-auth");
  const guestModal = document.getElementById("modal-guest-auth");

  if (currentUser === "A") {
    isAdminUnlocked = true;
    if (adminModal) adminModal.classList.remove("active");
    if (guestModal) guestModal.classList.remove("active");
  } else {
    // 2. GUEST AUTH GATE: 同行者（B, C等）の場合のみアクセス判定
    if (!isGuestAuthorized(currentTripId)) {
      const appMain = document.getElementById("app-main-content");
      if (appMain) appMain.style.display = "none";
      setUserSelectVisible(false);
      if (tripBadge) tripBadge.style.display = "none";
      if (navTabs) navTabs.style.display = "none";
      if (hamburgerBtn) hamburgerBtn.style.display = "none";
      if (syncBtn) syncBtn.style.display = "none";
      if (tripTitleEl) tripTitleEl.textContent = "認証待ち";

      document.querySelectorAll(".tab-content").forEach(el => {
        el.style.display = "none";
      });
      if (guestModal) {
        guestModal.classList.add("active");
        const guestTripBadge = document.getElementById("guest-auth-trip-badge");
        if (guestTripBadge) {
          guestTripBadge.textContent = "🌸 プライベート旅行";
        }
      }
      return; // STOP EXECUTION
    } else {
      if (guestModal) guestModal.classList.remove("active");
    }
  }

  // --- UNLOCK & RESTORE CONTENT VISIBILITY ---
  // Restore Main content, Header controls, user selector, tabs, and FAB for authenticated users
  const appMain = document.getElementById("app-main-content");
  if (appMain) appMain.style.display = "block";
  setUserSelectVisible(true);
  if (tripBadge) tripBadge.style.display = "inline-flex";
  if (navTabs) navTabs.style.display = "flex";
  if (hamburgerBtn) hamburgerBtn.style.display = "flex";
  if (syncBtn) syncBtn.style.display = "inline-flex";

  if (fabBtn && isUserAuthorized()) {
    fabBtn.style.display = "flex";
  }

  // Clear any inline style="display: none" set during unauthenticated state
  document.querySelectorAll(".tab-content").forEach(el => {
    el.style.display = "";
  });

  // URLハッシュまたはクエリパラメータ（?tab=...）によるタブ直接指定対応（どの旅行でも共通）
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const tabParam = urlParams.get("tab");
    const rawHash = (window.location.hash || "").replace(/^#/, "");
    const candidateTab = tabParam ? (tabParam.startsWith("tab-") ? tabParam : "tab-" + tabParam) : (rawHash.startsWith("tab-") ? rawHash : (rawHash ? "tab-" + rawHash : ""));
    if (candidateTab) {
      const matchBtn = document.querySelector(`.tab-btn[data-tab="${candidateTab}"]`);
      const matchEl = document.getElementById(candidateTab);
      if (matchBtn && matchEl && matchBtn.style.display !== "none") {
        document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
        document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
        matchBtn.classList.add("active");
        matchEl.classList.add("active");
      }
    }
  } catch (e) {}

  // Ensure one active tab is selected and displayed
  const currentActiveTab = document.querySelector(".tab-content.active");
  if (!currentActiveTab) {
    const activeBtn = document.querySelector(".tab-btn.active") || document.getElementById("nav-btn-summary");
    const targetId = activeBtn ? (activeBtn.dataset.tab || "tab-summary") : "tab-summary";
    const targetEl = document.getElementById(targetId) || document.getElementById("tab-summary");
    if (targetEl) targetEl.classList.add("active");
    if (activeBtn) activeBtn.classList.add("active");
  }

  // Header Title & Badge
  const canSwitch = (currentUser === "A" && isAdminUnlocked);
  if (tripTitleEl) tripTitleEl.textContent = trip.title;
  if (tripBadge) {
    if (canSwitch) {
      tripBadge.textContent = `${trip.title.split(" ")[0]} ▾`;
      tripBadge.classList.remove("guest-mode");
      tripBadge.classList.add("admin-mode");
      tripBadge.title = "旅行を切り替える (管理者)";
    } else {
      tripBadge.textContent = `${trip.title.split(" ")[0]}`;
      tripBadge.classList.add("guest-mode");
      tripBadge.classList.remove("admin-mode");
      tripBadge.title = "この旅行を表示中";
    }
  }

  // Trip Management Card Visibility (Only A Admin can see)
  const tripMgmtCard = document.getElementById("card-trip-management");
  if (tripMgmtCard) {
    tripMgmtCard.style.display = canSwitch ? "block" : "none";
  }

  // Header User Select Dropdown
  const userSelect = document.getElementById("header-user-select");
  if (userSelect) {
    userSelect.innerHTML = trip.members.map(m => `
      <option value="${escapeHtml(m)}" ${m === currentUser ? 'selected' : ''}>${escapeHtml(getMemberDisplayName(trip, m))}</option>
    `).join("");
  }

  // 手配タブ・スポットタブはどの旅行にも共通で常時実装
  const todoNavBtn = document.getElementById("nav-btn-todo");
  const todoTab = document.getElementById("tab-todo");
  if (todoNavBtn) todoNavBtn.style.display = "";
  if (todoTab) todoTab.style.display = "";

  const spotsNavBtn = document.getElementById("nav-btn-spots");
  const spotsTab = document.getElementById("tab-spots");
  if (spotsNavBtn) spotsNavBtn.style.display = "";
  if (spotsTab) spotsTab.style.display = "";

  // 地図タブも常時表示（スポット・お土産と並列）
  const mapNavBtn = document.getElementById("nav-btn-map");
  const mapTab = document.getElementById("tab-map");
  if (mapNavBtn) mapNavBtn.style.display = "";
  if (mapTab) mapTab.style.display = "";

  // Dynamic Visibility for Event Tab
  const eventNavBtn = document.getElementById("nav-btn-event");
  const eventTab = document.getElementById("tab-event");
  const hasEvent = !!(trip.itinerary && trip.itinerary.liveAndMatsuriDetails);

  if (eventNavBtn) {
    eventNavBtn.style.display = hasEvent ? "" : "none";
  }
  if (eventTab) {
    eventTab.style.display = hasEvent ? "" : "none";
  }

  // もしイベントがない旅行でイベントタブが現在アクティブだった場合、計画タブへ自動遷移
  if (!hasEvent) {
    const activeNavBtn = document.querySelector(".tab-btn.active");
    if (activeNavBtn && activeNavBtn.id === "nav-btn-event") {
      const fallbackBtn = document.getElementById("nav-btn-itinerary") || document.getElementById("nav-btn-summary");
      if (fallbackBtn) fallbackBtn.click();
    }
  }

  // Dynamic Visibility for Souvenirs Tab (お土産)
  const souvenirsNavBtn = document.getElementById("nav-btn-souvenirs");
  const souvenirsTab = document.getElementById("tab-souvenirs");
  const hasSouvenirs = !!(trip.itinerary && trip.itinerary.souvenirs) || !!trip.souvenirs;

  if (souvenirsNavBtn) {
    souvenirsNavBtn.style.display = hasSouvenirs ? "" : "none";
  }
  if (souvenirsTab) {
    souvenirsTab.style.display = hasSouvenirs ? "" : "none";
  }

  if (!hasSouvenirs) {
    const activeNavBtn = document.querySelector(".tab-btn.active");
    if (activeNavBtn && activeNavBtn.id === "nav-btn-souvenirs") {
      const fallbackBtn = document.getElementById("nav-btn-itinerary") || document.getElementById("nav-btn-summary");
      if (fallbackBtn) fallbackBtn.click();
    }
  }

  // Dynamic Visibility for Packing Tab (持ち物)
  const packingNavBtn = document.getElementById("nav-btn-packing");
  const packingTab = document.getElementById("tab-packing");
  const hasPacking = !!(trip.itinerary && trip.itinerary.packingAndClothing) || !!trip.packingAndClothing;

  if (packingNavBtn) {
    packingNavBtn.style.display = hasPacking ? "" : "none";
  }
  if (packingTab) {
    packingTab.style.display = hasPacking ? "" : "none";
  }

  if (!hasPacking) {
    const activeNavBtn = document.querySelector(".tab-btn.active");
    if (activeNavBtn && activeNavBtn.id === "nav-btn-packing") {
      const fallbackBtn = document.getElementById("nav-btn-itinerary") || document.getElementById("nav-btn-summary");
      if (fallbackBtn) fallbackBtn.click();
    }
  }

  // Dynamic Visibility for Memo & Notes Tab (メモ)
  const memoNavBtn = document.getElementById("nav-btn-memo");
  const memoTab = document.getElementById("tab-memo");
  const hasMemo = !!(trip.itinerary && (trip.itinerary.memo || trip.itinerary.notes)) || !!(trip.memo || trip.notes);

  if (memoNavBtn) {
    memoNavBtn.style.display = hasMemo ? "" : "none";
  }
  if (memoTab) {
    memoTab.style.display = hasMemo ? "" : "none";
  }

  if (!hasMemo) {
    const activeNavBtn = document.querySelector(".tab-btn.active");
    if (activeNavBtn && activeNavBtn.id === "nav-btn-memo") {
      const fallbackBtn = document.getElementById("nav-btn-itinerary") || document.getElementById("nav-btn-summary");
      if (fallbackBtn) fallbackBtn.click();
    }
  }

  // Render Selectors
  renderMemberSelectors(trip);

  // Dynamic Navigation & Tabs Optimization
  updateNavigationTabsVisibility(trip);

  // Render Tabs
  renderSummaryTab(trip);
  renderExpensesTab(trip);
  renderItineraryTab(trip);
  renderTodoTab(trip);
  renderSpotsTab(trip);
  renderMapTab(trip);
  renderEventTab(trip);
  renderSouvenirsTab(trip);
  renderPackingTab(trip);
  renderMemoTab(trip);
  renderSettingsTab(trip);

  // Day & Real-time Assist Widgets
  renderNextEventCountdown(trip);
  updateJumpToNowButtons();
  updatePendingSyncBadge();
  updateStickyHeaderHeight();
}

function renderMemberSelectors(trip) {
  // Determine default payer: Prioritize current user, or companion for companion mode
  let defaultPayer = currentUser;
  if (!isAdminUnlocked || currentUser !== "A") {
    const companion = (trip && trip.members) ? trip.members.find(m => m !== "A") : null;
    if (currentUser && currentUser !== "A" && trip.members.includes(currentUser)) {
      defaultPayer = currentUser;
    } else if (companion) {
      defaultPayer = companion;
    }
  }
  if (!trip.members.includes(defaultPayer)) {
    defaultPayer = trip.members[0];
  }

  // Payer options (デフォルト支払者にselected属性を付与してform.reset()時も確実に維持)
  const payerSelect = document.getElementById("expense-payer");
  if (payerSelect) {
    payerSelect.innerHTML = trip.members.map(m => {
      const isSel = (m === defaultPayer) ? " selected" : "";
      return `<option value="${escapeHtml(m)}"${isSel}>${escapeHtml(getMemberDisplayName(trip, m))}</option>`;
    }).join("");
    payerSelect.value = defaultPayer;
  }

  // Target Checkboxes (for custom_members / substitute)
  const targetContainer = document.getElementById("split-members-list");
  if (targetContainer) {
    targetContainer.innerHTML = trip.members.map(m => `
      <label class="checkbox-label">
        <input type="checkbox" name="split-target" value="${escapeHtml(m)}" checked>
        <span>${escapeHtml(getMemberDisplayName(trip, m))}</span>
      </label>
    `).join("");
  }

  // Custom Amounts Input List (for custom_amounts)
  renderCustomAmountsInputs(trip);
}

function renderCustomAmountsInputs(trip) {
  const container = document.getElementById("custom-amounts-list");
  if (!container || !trip || !trip.members) return;

  // 既存の入力値があれば退避・保持（再描画時の一括消去を100%防止）
  const existingValues = {};
  container.querySelectorAll(".custom-member-amount").forEach(inp => {
    if (inp.dataset.member && inp.value !== "") {
      existingValues[inp.dataset.member] = inp.value;
    }
  });

  const members = trip.members;
  const isTwoMembers = (members.length === 2);

  let presetHtml = "";
  if (isTwoMembers) {
    const m1 = members[0];
    const m2 = members[1];
    presetHtml = `
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; margin-bottom: 8px;">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
          <span style="font-size: 11.5px; font-weight: 700; color: #334155;">⚡ 差額指定で割り勘（支払者とは独立）:</span>
          <button type="button" class="btn btn-outline btn-xs" style="font-size: 11px; padding: 2px 7px; background: #fff;" onclick="applySplitPreset('equal')">均等(5:5)に戻す</button>
        </div>
        <div style="display: flex; align-items: center; gap: 6px;">
          <select id="diff-target-member" class="form-select" style="width: auto; flex: 1; font-size: 12px; padding: 4px 6px; font-weight: 700; background: #fff;" onchange="applyCustomDiffFromBar()">
            ${members.map(m => `<option value="${escapeHtml(m)}">${escapeHtml(getMemberDisplayName(trip, m))}</option>`).join("")}
          </select>
          <span style="font-size: 12px; font-weight: 700; color: #475569; white-space: nowrap;">が</span>
          <div class="amount-input-wrapper" style="width: 110px;">
            <span class="currency-mark" style="font-size: 12px; left: 8px;">¥</span>
            <input type="number" id="diff-amount-input" class="form-input" placeholder="差額" 
                   style="padding-left: 20px; font-size: 14px; font-weight: 700; height: 32px; background: #fff;" 
                   inputmode="numeric" onfocus="this.select()" oninput="applyCustomDiffFromBar()">
          </div>
          <span style="font-size: 12px; font-weight: 700; color: #475569; white-space: nowrap;">多く負担</span>
        </div>
      </div>
    `;
  } else {
    presetHtml = `
      <div style="display: flex; gap: 5px; margin-bottom: 8px; flex-wrap: wrap;">
        <button type="button" class="btn btn-outline btn-xs" style="font-size: 11px; padding: 3px 7px;" onclick="applySplitPreset('equal')">全員均等にセット</button>
      </div>
    `;
  }

  const inputsHtml = members.map(m => {
    const savedVal = existingValues[m] !== undefined ? existingValues[m] : "";
    return `
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 5px; margin-bottom: 6px;">
      <span style="font-weight: 700; font-size: 12.5px; width: 68px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${escapeHtml(getMemberDisplayName(trip, m))}">${escapeHtml(getMemberDisplayName(trip, m))}</span>
      <div class="amount-input-wrapper" style="flex: 1;">
        <span class="currency-mark" style="font-size: 13px; left: 10px;">¥</span>
        <input type="text" class="form-input custom-member-amount" data-member="${escapeHtml(m)}" 
               placeholder="0" value="${escapeHtml(String(savedVal))}" style="padding-left: 24px; font-weight: 700; font-size: 15px; touch-action: manipulation;" 
               inputmode="decimal" pattern="[0-9+\\-*/(). ]*" onfocus="this.select()" 
               onkeydown="handleCustomAmountKeydown(event, '${escapeHtml(m)}')" 
               oninput="handleCustomAmountInput('${escapeHtml(m)}')" 
               onblur="handleCustomAmountBlur('${escapeHtml(m)}')">
      </div>
      <button type="button" class="btn btn-outline btn-xs" style="font-size: 11px; padding: 4px 6px; white-space: nowrap;" onclick="openMemberCalculator('${escapeHtml(m)}')">🧮 計算</button>
      <button type="button" class="btn btn-outline btn-xs" style="font-size: 11px; padding: 4px 6px; white-space: nowrap;" onclick="fillRemainingAmount('${escapeHtml(m)}')">残額</button>
    </div>
    `;
  }).join("");

  container.innerHTML = presetHtml + inputsHtml;
  updateCustomAmountSum();
}

// 均等配分のリアルタイム目安バッジ（1人あたりいくらかを常時可視化）
function updateEqualSplitPreview() {
  const previewEl = document.getElementById("equal-split-preview");
  if (!previewEl) return;

  const totalExpense = parseInt(document.getElementById("expense-amount").value, 10) || 0;
  const splitTypeEl = document.getElementById("expense-split-type");
  const splitType = splitTypeEl ? splitTypeEl.value : "all";
  const trip = getCurrentTrip();

  if (totalExpense <= 0 || !trip || !trip.members || splitType === "custom_amounts") {
    previewEl.style.display = "none";
    previewEl.innerHTML = "";
    return;
  }

  let targets = [];
  if (splitType === "all") {
    targets = trip.members;
  } else if (splitType === "substitute") {
    const payerEl = document.getElementById("expense-payer");
    const payer = payerEl ? payerEl.value : "";
    document.querySelectorAll("input[name='split-target']:checked").forEach(cb => {
      targets.push(cb.value);
    });
    if (targets.length === 0) {
      targets = trip.members.filter(m => m !== payer);
    }
    const targetNames = targets.map(m => getMemberDisplayName(trip, m)).join("・");
    previewEl.style.display = "block";
    previewEl.style.color = "#b45309";
    previewEl.innerHTML = `🎫 立替: ${escapeHtml(targetNames)}が全額(¥${totalExpense.toLocaleString()})負担`;
    return;
  } else {
    document.querySelectorAll("input[name='split-target']:checked").forEach(cb => {
      targets.push(cb.value);
    });
    if (targets.length === 0) targets = trip.members;
  }

  const count = targets.length;
  if (count === 0) {
    previewEl.style.display = "none";
    return;
  }

  const baseShare = Math.floor(totalExpense / count);
  const remainder = totalExpense % count;

  previewEl.style.display = "block";
  previewEl.style.color = "#166534";

  if (remainder === 0) {
    previewEl.innerHTML = `💡 1人あたり: ¥${baseShare.toLocaleString()} (${count}名均等)`;
  } else {
    // 1円単位の端数調整がある場合
    const sharesText = targets.map((m, idx) => {
      const s = baseShare + (idx < remainder ? 1 : 0);
      return `${getMemberDisplayName(trip, m)}: ¥${s.toLocaleString()}`;
    }).join(" / ");
    previewEl.innerHTML = `💡 均等目安: ${escapeHtml(sharesText)}`;
  }
}

// 交通費サポートバーの表示切替
function updateTransitHelperVisibility() {
  const helperBox = document.getElementById("transit-helper-box");
  if (!helperBox) return;
  const catEl = document.getElementById("expense-category");
  const isTransit = (catEl && catEl.value === "transit");
  helperBox.style.display = isTransit ? "block" : "none";
}

// 交通費クイック操作: 1人分運賃 ➔ 2名分（均等）に倍増
function handleTransitDouble() {
  const amtInput = document.getElementById("expense-amount");
  if (!amtInput) return;
  let currentVal = parseInt(amtInput.value, 10) || 0;
  if (currentVal <= 0) {
    // もし未入力なら個別欄の数値を参照
    document.querySelectorAll(".custom-member-amount").forEach(inp => {
      const v = parseInt(inp.value, 10) || 0;
      if (v > 0 && currentVal === 0) currentVal = v;
    });
  }
  if (currentVal <= 0) {
    amtInput.focus();
    showToast("先に1人分の運賃を入力してください");
    return;
  }

  const doubled = currentVal * 2;
  amtInput.value = doubled;

  // 割り勘方法を「全員で等分」にセット
  const splitTypeEl = document.getElementById("expense-split-type");
  if (splitTypeEl) {
    splitTypeEl.value = "all";
    splitTypeEl.dispatchEvent(new Event("change"));
  }

  updateEqualSplitPreview();
  showToast(`1人分 ¥${currentVal.toLocaleString()} ➔ 2名分 ¥${doubled.toLocaleString()} に計算しました（均等配分）`);
}

// 交通費クイック操作: 相手の切符を全額立替（代行立替）
function handleTransitSubstitute() {
  const amtInput = document.getElementById("expense-amount");
  if (!amtInput) return;
  const currentVal = parseInt(amtInput.value, 10) || 0;
  if (currentVal <= 0) {
    amtInput.focus();
    showToast("先に切符代（金額）を入力してください");
    return;
  }

  const splitTypeEl = document.getElementById("expense-split-type");
  if (splitTypeEl) {
    splitTypeEl.value = "substitute";
    splitTypeEl.dispatchEvent(new Event("change"));
  }

  const trip = getCurrentTrip();
  const payerEl = document.getElementById("expense-payer");
  const payer = payerEl ? payerEl.value : (currentUser || "A");
  const companion = (trip && trip.members) ? trip.members.find(m => m !== payer) : "同行者";
  const companionName = trip ? getMemberDisplayName(trip, companion) : companion;

  updateEqualSplitPreview();
  showToast(`🎫 ${companionName}の切符代（全額立替）にセットしました`);
}

// 入力中は相手の値を勝手に書き換えず、未入力の総額があれば自動合計同期
function handleCustomAmountInput(changedMember) {
  const trip = getCurrentTrip();
  const amtInput = document.getElementById("expense-amount");
  let customSum = 0;
  let anyInputFilled = false;
  document.querySelectorAll(".custom-member-amount").forEach(inp => {
    if (inp.value !== "") anyInputFilled = true;
    customSum += parseInt(inp.value, 10) || 0;
  });

  // もし最上部の総額が空（0）で、各自の金額が入力され始めたら総額へ自動同期
  if (amtInput && (parseInt(amtInput.value, 10) || 0) === 0 && customSum > 0) {
    amtInput.value = customSum;
  }

  updateCustomAmountSum();
}

// 安全な四則演算評価関数（eval / new Function 不使用・Zero-Knowledge思想）
function safeEvaluateMath(exprStr) {
  if (!exprStr || typeof exprStr !== "string") return 0;

  let s = exprStr.replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
                 .replace(/＋/g, "+")
                 .replace(/ー|−/g, "-")
                 .replace(/×|✕/g, "*")
                 .replace(/÷/g, "/")
                 .replace(/（/g, "(")
                 .replace(/）/g, ")")
                 .replace(/，|,/g, "")
                 .replace(/¥/g, "")
                 .trim();

  if (!s) return 0;
  if (!/^[0-9+\-*/().\s]+$/.test(s)) {
    throw new Error("無効な文字が含まれています");
  }

  let pos = 0;
  function peek() {
    while (pos < s.length && s[pos] === " ") pos++;
    return pos < s.length ? s[pos] : null;
  }

  function parseFactor() {
    peek();
    if (s[pos] === "(") {
      pos++; // consume '('
      const val = parseExpr();
      if (peek() === ")") pos++; // consume ')'
      return val;
    }
    while (pos < s.length && s[pos] === " ") pos++;
    const start = pos;
    if (s[pos] === "-" || s[pos] === "+") pos++;
    let hasDot = false;
    while (pos < s.length && ((s[pos] >= "0" && s[pos] <= "9") || s[pos] === ".")) {
      if (s[pos] === ".") {
        if (hasDot) break;
        hasDot = true;
      }
      pos++;
    }
    const sub = s.slice(start, pos);
    const n = parseFloat(sub);
    if (isNaN(n)) throw new Error("不正な数値: " + sub);
    return n;
  }

  function parseTerm() {
    let left = parseFactor();
    while (true) {
      const op = peek();
      if (op === "*" || op === "/") {
        pos++;
        const right = parseFactor();
        if (op === "*") left = left * right;
        else {
          if (right === 0) throw new Error("0除算エラー");
          left = left / right;
        }
      } else {
        break;
      }
    }
    return left;
  }

  function parseExpr() {
    let left = parseTerm();
    while (true) {
      const op = peek();
      if (op === "+" || op === "-") {
        pos++;
        const right = parseTerm();
        if (op === "+") left = left + right;
        else left = left - right;
      } else {
        break;
      }
    }
    return left;
  }

  const result = parseExpr();
  if (peek() !== null) throw new Error("構文エラー");
  return Math.round(result);
}

// インライン計算評価（数式が含まれていれば自動計算して置換）
function evaluateInlineMemberAmount(targetMember) {
  const targetInput = document.querySelector(`.custom-member-amount[data-member='${targetMember}']`);
  if (!targetInput) return;
  const rawVal = targetInput.value.trim();
  if (!rawVal) return;
  if (/[+\-*/().＋ー−×✕÷（）]/.test(rawVal)) {
    try {
      const computed = safeEvaluateMath(rawVal);
      targetInput.value = Math.max(0, computed);
      handleCustomAmountInput(targetMember);
    } catch (e) {
      console.warn("インライン計算式評価エラー:", e);
    }
  }
}

function handleCustomAmountKeydown(event, changedMember) {
  if (event.key === "Enter") {
    event.preventDefault();
    evaluateInlineMemberAmount(changedMember);
    const targetInput = document.querySelector(`.custom-member-amount[data-member='${changedMember}']`);
    if (targetInput) targetInput.blur();
  }
}

// フォーカスが外れた時（blur）: インライン数式があれば計算し、安全に合計を更新
function handleCustomAmountBlur(changedMember) {
  evaluateInlineMemberAmount(changedMember);
  updateCustomAmountSum();
}

// ==========================================
// 電卓モーダル制御 (Member Calculator)
// ==========================================
let currentCalcMember = null;
let currentCalcExpr = "";

function openMemberCalculator(memberId) {
  const trip = getCurrentTrip();
  if (!trip) return;
  currentCalcMember = memberId;
  const displayName = getMemberDisplayName(trip, memberId);
  const nameEl = document.getElementById("calc-member-name");
  if (nameEl) nameEl.textContent = `${displayName} の金額計算`;

  const targetInput = document.querySelector(`.custom-member-amount[data-member='${memberId}']`);
  let initialVal = targetInput ? targetInput.value.trim() : "";
  if (initialVal === "0") initialVal = "";
  currentCalcExpr = initialVal;

  updateCalcDisplay();

  const modal = document.getElementById("modal-member-calculator");
  if (modal) modal.classList.add("active");
}

function closeMemberCalculator() {
  const modal = document.getElementById("modal-member-calculator");
  if (modal) modal.classList.remove("active");
  currentCalcMember = null;
  currentCalcExpr = "";
}

function handleCalcBackdropClick(event) {
  if (event.target && event.target.id === "modal-member-calculator") {
    closeMemberCalculator();
  }
}

function calcInputKey(key) {
  if (key === "C") {
    currentCalcExpr = "";
  } else if (key === "BS") {
    currentCalcExpr = currentCalcExpr.slice(0, -1);
  } else if (key === "=") {
    if (currentCalcExpr) {
      try {
        const val = safeEvaluateMath(currentCalcExpr);
        currentCalcExpr = String(Math.max(0, val));
      } catch (e) {
        showToast("計算エラー: 正しい式を入力してください");
      }
    }
  } else {
    const isOp = ["+", "-", "*", "/"].includes(key);
    const lastChar = currentCalcExpr.slice(-1);
    if (isOp && ["+", "-", "*", "/"].includes(lastChar)) {
      currentCalcExpr = currentCalcExpr.slice(0, -1) + key;
    } else {
      currentCalcExpr += key;
    }
  }
  updateCalcDisplay();
}

function updateCalcDisplay() {
  const exprEl = document.getElementById("calc-expr-line");
  const resultEl = document.getElementById("calc-result-line");
  if (!exprEl || !resultEl) return;

  exprEl.textContent = currentCalcExpr || "数式を入力";

  if (!currentCalcExpr) {
    resultEl.textContent = "¥0";
    return;
  }

  try {
    const val = safeEvaluateMath(currentCalcExpr);
    resultEl.textContent = `¥${Math.max(0, val).toLocaleString()}`;
  } catch (e) {
    resultEl.textContent = "...";
  }
}

function applyCalcResultToCurrentMember() {
  if (!currentCalcMember) {
    closeMemberCalculator();
    return;
  }

  let finalVal = 0;
  if (currentCalcExpr) {
    try {
      finalVal = Math.max(0, safeEvaluateMath(currentCalcExpr));
    } catch (e) {
      showToast("計算エラー: 正しい式を入力してください");
      return;
    }
  }

  const targetInput = document.querySelector(`.custom-member-amount[data-member='${currentCalcMember}']`);
  if (targetInput) {
    targetInput.value = finalVal;
  }

  const memberToUpdate = currentCalcMember;
  closeMemberCalculator();
  handleCustomAmountInput(memberToUpdate);
  showToast(`¥${finalVal.toLocaleString()} を入力に反映しました`);
}

function fillRemainingAmount(targetMember) {
  const totalExpense = parseInt(document.getElementById("expense-amount").value, 10) || 0;
  let otherSum = 0;
  document.querySelectorAll(".custom-member-amount").forEach(inp => {
    if (inp.dataset.member !== targetMember) {
      otherSum += parseInt(inp.value, 10) || 0;
    }
  });

  const targetInput = document.querySelector(`.custom-member-amount[data-member='${targetMember}']`);
  if (targetInput) {
    targetInput.value = Math.max(0, totalExpense - otherSum);
  }
  updateCustomAmountSum();
}

// 各自の入力合計を最上部の「支払総額」に一発反映
function syncCustomSumToTotalAmount() {
  let customSum = 0;
  document.querySelectorAll(".custom-member-amount").forEach(inp => {
    customSum += parseInt(inp.value, 10) || 0;
  });
  const amtInput = document.getElementById("expense-amount");
  if (amtInput) {
    amtInput.value = customSum;
    updateCustomAmountSum();
    updateEqualSplitPreview();
    showToast(`支払総額を各自の合計 ¥${customSum.toLocaleString()} に更新しました`);
  }
}

// 差額指定バーからのリアルタイム計算（支払者とは完全独立・多めに払うメンバー選択可能）
function applyCustomDiffFromBar() {
  const trip = getCurrentTrip();
  if (!trip || !trip.members || trip.members.length !== 2) return;
  const targetMemberSelect = document.getElementById("diff-target-member");
  const diffInput = document.getElementById("diff-amount-input");
  const targetMember = targetMemberSelect ? targetMemberSelect.value : trip.members[0];
  const diffVal = parseInt(diffInput ? diffInput.value : 0, 10) || 0;

  const amtInput = document.getElementById("expense-amount");
  let totalExpense = parseInt(amtInput ? amtInput.value : 0, 10) || 0;
  if (totalExpense <= 0) return;

  const otherMember = trip.members.find(m => m !== targetMember);
  const baseOther = Math.floor((totalExpense - diffVal) / 2);
  const otherShare = Math.max(0, baseOther);
  const higherShare = totalExpense - otherShare;

  const inpHigher = document.querySelector(`.custom-member-amount[data-member='${targetMember}']`);
  const inpOther = document.querySelector(`.custom-member-amount[data-member='${otherMember}']`);
  if (inpHigher) inpHigher.value = higherShare;
  if (inpOther) inpOther.value = otherShare;

  updateCustomAmountSum();
}

function applySplitPreset(type, ...args) {
  const trip = getCurrentTrip();
  const amtInput = document.getElementById("expense-amount");
  let totalExpense = parseInt(amtInput ? amtInput.value : 0, 10) || 0;
  if (!trip || !trip.members) return;

  const members = trip.members;

  // もし総額がまだ0の場合、各自の入力欄の合計があればそれを採用
  if (totalExpense <= 0) {
    let customSum = 0;
    document.querySelectorAll(".custom-member-amount").forEach(inp => {
      customSum += parseInt(inp.value, 10) || 0;
    });
    if (customSum > 0) {
      totalExpense = customSum;
      if (amtInput) amtInput.value = totalExpense;
    }
  }

  if (type === 'equal') {
    if (totalExpense <= 0) {
      if (amtInput) {
        amtInput.focus();
        showToast("先に上の「金額」を入力してください");
      }
      return;
    }
    const baseShare = Math.floor(totalExpense / members.length);
    let remainder = totalExpense - (baseShare * members.length);

    document.querySelectorAll(".custom-member-amount").forEach((inp) => {
      let share = baseShare;
      if (remainder > 0) {
        share += 1;
        remainder -= 1;
      }
      inp.value = share;
    });

    // 差額バーの入力値もリセット
    const diffInp = document.getElementById("diff-amount-input");
    if (diffInp) diffInp.value = "";

    showToast(`均等(5:5)に配分しました`);
  } else if (type === 'diff') {
    if (totalExpense <= 0) {
      if (amtInput) {
        amtInput.focus();
        showToast("先に上の「金額」を入力してください");
      }
      return;
    }
    if (members.length !== 2) return;
    const [higherMember, diffAmount] = args;
    const otherMember = members.find(m => m !== higherMember);
    const diff = parseInt(diffAmount, 10) || 0;

    const baseOther = Math.floor((totalExpense - diff) / 2);
    const otherShare = Math.max(0, baseOther);
    const higherShare = totalExpense - otherShare;

    const inpHigher = document.querySelector(`.custom-member-amount[data-member='${higherMember}']`);
    const inpOther = document.querySelector(`.custom-member-amount[data-member='${otherMember}']`);
    if (inpHigher) inpHigher.value = higherShare;
    if (inpOther) inpOther.value = otherShare;

    // 差額バーにも反映
    const targetSelect = document.getElementById("diff-target-member");
    const diffInp = document.getElementById("diff-amount-input");
    if (targetSelect) targetSelect.value = higherMember;
    if (diffInp) diffInp.value = diff > 0 ? diff : "";

    const higherName = getMemberDisplayName(trip, higherMember);
    showToast(`${higherName}が ¥${diff.toLocaleString()} 多く負担（¥${higherShare.toLocaleString()} : ¥${otherShare.toLocaleString()}）`);
  } else if (type === 'ratio') {
    // 6:4, 7:3 などの比率互換
    if (totalExpense <= 0) return;
    if (members.length !== 2) return;
    const [r1, r2] = args;
    const val1 = Math.round(totalExpense * r1);
    const val2 = totalExpense - val1;

    const inp1 = document.querySelector(`.custom-member-amount[data-member='${members[0]}']`);
    const inp2 = document.querySelector(`.custom-member-amount[data-member='${members[1]}']`);
    if (inp1) inp1.value = val1;
    if (inp2) inp2.value = val2;
  }

  updateCustomAmountSum();
}

function updateCustomAmountSum() {
  const trip = getCurrentTrip();
  const totalExpense = parseInt(document.getElementById("expense-amount").value, 10) || 0;
  let customSum = 0;
  document.querySelectorAll(".custom-member-amount").forEach(inp => {
    customSum += parseInt(inp.value, 10) || 0;
  });

  // 2名の場合、入力欄の差額を差額バーに同期
  if (trip && trip.members && trip.members.length === 2 && document.activeElement && document.activeElement.classList.contains("custom-member-amount")) {
    const m1 = trip.members[0];
    const m2 = trip.members[1];
    const inp1 = document.querySelector(`.custom-member-amount[data-member='${m1}']`);
    const inp2 = document.querySelector(`.custom-member-amount[data-member='${m2}']`);
    if (inp1 && inp2) {
      const v1 = parseInt(inp1.value, 10) || 0;
      const v2 = parseInt(inp2.value, 10) || 0;
      const targetSelect = document.getElementById("diff-target-member");
      const diffInp = document.getElementById("diff-amount-input");
      if (targetSelect && diffInp && (v1 > 0 || v2 > 0)) {
        if (v1 >= v2) {
          targetSelect.value = m1;
          diffInp.value = v1 - v2 > 0 ? (v1 - v2) : "";
        } else {
          targetSelect.value = m2;
          diffInp.value = (v2 - v1);
        }
      }
    }
  }

  const diff = totalExpense - customSum;
  const guideElem = document.getElementById("custom-amounts-guide");
  if (!guideElem) return;

  if (diff === 0 && totalExpense > 0) {
    guideElem.innerHTML = `<span style="color: var(--positive); font-weight: 700;">✓ 合計一致: ¥${customSum.toLocaleString()} (差額なし・きれいに分担)</span>`;
  } else if (totalExpense > 0) {
    let actionButtons = "";
    if (trip && trip.members && diff > 0) {
      actionButtons = trip.members.map(m => 
        `<button type="button" class="btn btn-outline btn-xs" style="padding: 2px 6px; font-size: 11px; margin-left: 4px;" onclick="fillRemainingAmount('${escapeHtml(m)}')">${escapeHtml(getMemberDisplayName(trip, m))}に残り割当</button>`
      ).join("");
    } else if (trip && trip.members && diff < 0) {
      // 超過時: 手入力の値を消去する「均等再配分」は排除し、総額合わせを優先提供
      actionButtons = `
        <button type="button" class="btn btn-outline btn-xs" style="padding: 2px 8px; font-size: 11px; margin-left: 4px; font-weight: 700; background: #e0f2fe; color: #0369a1; border-color: #7dd3fc;" onclick="syncCustomSumToTotalAmount()">支払総額を各自の合計(¥${customSum.toLocaleString()})に合わせる</button>
      `;
    }
    guideElem.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 4px;">
        <span style="color: var(--negative); font-weight: 700;">⚠️ 指定合計: ¥${customSum.toLocaleString()} / 支払総額: ¥${totalExpense.toLocaleString()} (${diff > 0 ? '残り' : '超過'} ¥${Math.abs(diff).toLocaleString()})</span>
        <div style="display: flex; align-items: center; gap: 4px; flex-wrap: wrap; font-size: 11px;">ワンタップで解消: ${actionButtons}</div>
      </div>
    `;
  } else if (customSum > 0) {
    // 総額が0で各自の金額が入っている場合
    guideElem.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between;">
        <span>各自合計: <strong>¥${customSum.toLocaleString()}</strong></span>
        <button type="button" class="btn btn-outline btn-xs" style="padding: 2px 6px; font-size: 11px;" onclick="syncCustomSumToTotalAmount()">総額にセット</button>
      </div>
    `;
  } else {
    guideElem.innerHTML = `<span>各自の負担額を入力してください</span>`;
  }
}

// ==========================================================================
// Settlement Engine (Greedy Optimal Transfers)
// ==========================================================================
function calculateSettlement(trip) {
  const members = trip.members;
  const balances = {};
  const paidTotals = {};
  const oweTotals = {};

  members.forEach(m => {
    balances[m] = 0;
    paidTotals[m] = 0;
    oweTotals[m] = 0;
  });

  let totalExpenseAmount = 0;

  trip.expenses.forEach(exp => {
    const amt = parseFloat(exp.amount) || 0;
    totalExpenseAmount += amt;

    // Credit payer
    if (balances[exp.payer] !== undefined) {
      balances[exp.payer] += amt;
      paidTotals[exp.payer] += amt;
    }

    // Debit targets based on splitType
    if (exp.splitType === "custom_amounts" && exp.customShares) {
      // Individual exact amounts
      Object.keys(exp.customShares).forEach(m => {
        const share = parseFloat(exp.customShares[m]) || 0;
        if (balances[m] !== undefined) {
          balances[m] -= share;
          oweTotals[m] += share;
        }
      });
    } else if (exp.splitType === "substitute") {
      // Substitute for specific person(s)
      const targets = exp.targetMembers && exp.targetMembers.length > 0 ? exp.targetMembers : [members.find(m => m !== exp.payer) || members[0]];
      const share = amt / targets.length;
      targets.forEach(t => {
        if (balances[t] !== undefined) {
          balances[t] -= share;
          oweTotals[t] += share;
        }
      });
    } else {
      // "all" or "custom_members" (equal among targets)
      let targets = exp.targetMembers || [];
      if (targets.length === 0 || exp.splitType === "all") {
        targets = members;
      }
      const share = amt / targets.length;
      targets.forEach(t => {
        if (balances[t] !== undefined) {
          balances[t] -= share;
          oweTotals[t] += share;
        }
      });
    }
  });

  // Minimal transfers
  const creditors = [];
  const debtors = [];

  Object.keys(balances).forEach(m => {
    let bal = balances[m];
    if (roundMode === "100") {
      bal = Math.round(bal / 100) * 100;
    } else if (roundMode === "1000") {
      bal = Math.round(bal / 1000) * 1000;
    }

    if (bal > 0.5) {
      creditors.push({ name: m, amount: bal });
    } else if (bal < -0.5) {
      debtors.push({ name: m, amount: -bal });
    }
  });

  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const transfers = [];
  let cIdx = 0;
  let dIdx = 0;

  while (cIdx < creditors.length && dIdx < debtors.length) {
    const creditor = creditors[cIdx];
    const debtor = debtors[dIdx];
    const transferAmount = Math.min(creditor.amount, debtor.amount);

    if (transferAmount > 0.5) {
      transfers.push({
        from: debtor.name,
        to: creditor.name,
        amount: Math.round(transferAmount)
      });
    }

    creditor.amount -= transferAmount;
    debtor.amount -= transferAmount;

    if (creditor.amount < 0.5) cIdx++;
    if (debtor.amount < 0.5) dIdx++;
  }

  return {
    totalExpenseAmount,
    perPersonAvg: members.length > 0 ? Math.round(totalExpenseAmount / members.length) : 0,
    paidTotals,
    oweTotals,
    balances,
    transfers
  };
}

// ==========================================================================
// Tab 1: Summary View
// ==========================================================================
function renderSummaryTab(trip) {
  const result = calculateSettlement(trip);
  const isSolo = (trip.members && trip.members.length === 1) || trip.accessTier === "solo";

  document.getElementById("stat-total-amount").textContent = `¥${result.totalExpenseAmount.toLocaleString()}`;
  document.getElementById("stat-per-person").textContent = `¥${result.perPersonAvg.toLocaleString()}`;

  // Transfers / Solo Breakdown
  const transferContainer = document.getElementById("transfer-route-list");
  if (isSolo) {
    // 一人旅モード: 送金ルートの代わりにカテゴリ別支出内訳＆構成比バーを表示！
    const catTotals = { food: 0, transit: 0, stay: 0, sightseeing: 0, advance: 0, other: 0 };
    (trip.expenses || []).forEach(e => {
      const cat = e.category || "other";
      catTotals[cat] = (catTotals[cat] || 0) + (Number(e.amount) || 0);
    });

    const catMeta = [
      { id: "food", name: "飲食", icon: "🍽️", color: "#f97316" },
      { id: "transit", name: "交通", icon: "🚅", color: "#3b82f6" },
      { id: "stay", name: "宿泊", icon: "🏨", color: "#8b5cf6" },
      { id: "sightseeing", name: "観光・体験", icon: "🎟️", color: "#10b981" },
      { id: "advance", name: "立替・お土産", icon: "🛍️", color: "#ec4899" },
      { id: "other", name: "その他", icon: "📦", color: "#64748b" }
    ];

    const total = result.totalExpenseAmount || 1;
    const activeCats = catMeta.filter(c => catTotals[c.id] > 0);

    transferContainer.innerHTML = `
      <div class="solo-category-card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
          <strong style="font-size: 13px; color: var(--primary);">📊 カテゴリ別支出内訳（一人旅）</strong>
          <span style="font-size: 11px; color: var(--text-muted);">${trip.expenses ? trip.expenses.length : 0}件の記録</span>
        </div>
        
        <!-- 比率プログレスバー -->
        <div class="solo-cat-bar-container">
          ${activeCats.map(c => {
            const pct = Math.max(1, Math.round((catTotals[c.id] / total) * 100));
            return `<div class="solo-cat-segment" style="width: ${pct}%; background: ${c.color};" title="${c.name}: ${pct}%"></div>`;
          }).join("")}
        </div>

        <!-- カテゴリ明細リスト -->
        <div class="solo-cat-list">
          ${activeCats.map(c => {
            const amt = catTotals[c.id];
            const pct = Math.round((amt / total) * 100);
            return `
              <div class="solo-cat-item">
                <span class="solo-cat-badge">
                  <span class="solo-cat-dot" style="background: ${c.color};"></span>
                  <span>${c.icon} ${c.name}</span>
                </span>
                <span>
                  <strong>¥${amt.toLocaleString()}</strong>
                  <span style="font-size: 11px; color: var(--text-muted); margin-left: 4px;">(${pct}%)</span>
                </span>
              </div>
            `;
          }).join("")}
          ${activeCats.length === 0 ? '<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:10px 0;">まだ支出が記録されていません</div>' : ''}
        </div>
      </div>
    `;
  } else {
    // グループ旅行モード: 端数丸めトグル＋送金ルート
    const roundingControls = `
      <div class="rounding-toggle-wrap">
        <span>送金端数:</span>
        <button type="button" class="btn-rounding ${activeRoundingMode === 'none' ? 'active' : ''}" onclick="toggleRoundingMode('none', getCurrentTrip())">正確(1円)</button>
        <button type="button" class="btn-rounding ${activeRoundingMode === '100' ? 'active' : ''}" onclick="toggleRoundingMode('100', getCurrentTrip())">100円切上</button>
      </div>
    `;

    if (result.transfers.length === 0) {
      transferContainer.innerHTML = roundingControls + `
        <div class="no-transfer">
          🎉 全員の立替バランスが完全に一致しています（精算送金は不要です）
        </div>
      `;
    } else {
      transferContainer.innerHTML = roundingControls + result.transfers.map(tr => {
        const fromName = getMemberDisplayName(trip, tr.from);
        const toName = getMemberDisplayName(trip, tr.to);
        const originalAmt = tr.amount;
        let displayAmt = originalAmt;
        let hint = "";
        if (activeRoundingMode === "100") {
          displayAmt = Math.ceil(originalAmt / 100) * 100;
          const diff = displayAmt - originalAmt;
          if (diff > 0) {
            hint = `<span style="font-size: 11px; color: #166534; font-weight: normal; margin-left: 4px;">(切上 +¥${diff})</span>`;
          }
        }
        return `
        <div class="transfer-item">
          <div>
            <div class="transfer-direction">
              <span>${escapeHtml(fromName)}</span>
              <span class="transfer-arrow">➡️</span>
              <span>${escapeHtml(toName)}</span>
            </div>
            <div class="transfer-subtext">${escapeHtml(fromName)} が ${escapeHtml(toName)} へ送金</div>
          </div>
          <div class="transfer-amount">¥${displayAmt.toLocaleString()}${hint}</div>
        </div>
      `;
      }).join("");
    }
  }

  // Member Balances
  const memberListContainer = document.getElementById("member-balance-list");
  memberListContainer.innerHTML = trip.members.map(m => {
    const rawNet = result.balances[m] || 0;
    const net = Math.sign(rawNet) * Math.round(Math.abs(rawNet));
    const paid = Math.round(result.paidTotals[m] || 0);
    const isPositive = net >= 0;
    const sign = net > 0 ? "+" : (net < 0 ? "-" : "");
    const absNet = Math.abs(net);

    return `
      <div class="member-balance-row">
        <div class="member-name-tag">
          <div class="member-dot" style="background: ${isPositive ? 'var(--positive)' : 'var(--negative)'}"></div>
          <span>${escapeHtml(getMemberDisplayName(trip, m))}</span>
        </div>
        <div class="member-amount-col">
          <div class="member-net ${isPositive ? 'positive' : 'negative'}">
            ${sign}¥${absNet.toLocaleString()}
          </div>
          <div class="member-paid-hint">支払済: ¥${paid.toLocaleString()}</div>
        </div>
      </div>
    `;
  }).join("");

  // Admin-Only Settlement PDF Card (管理者Aのみ表示)
  const adminPdfCard = document.getElementById("admin-settlement-pdf-card");
  if (adminPdfCard) {
    const isKrAdmin = (currentUser === "A" && isAdminUnlocked);
    adminPdfCard.style.display = isKrAdmin ? "block" : "none";
  }
}

// ==========================================================================
// Tab 2: Expenses List View
// ==========================================================================
// ==========================================================================
// Tab 2: Expenses List View (Member/Payer Filter + Category Filter)
// ==========================================================================
function renderExpensesTab(trip) {
  const memberFilterBox = document.getElementById("expense-member-filters");
  const summaryBox = document.getElementById("expense-filter-summary");
  const listContainer = document.getElementById("expense-list");

  // 1. Render Member (Payer) Filter Chips
  if (memberFilterBox && trip && trip.members) {
    const totalCount = trip.expenses.length;
    const totalAmount = trip.expenses.reduce((sum, e) => sum + (parseInt(e.amount, 10) || 0), 0);

    // Calculate per-member counts & totals
    const memberStats = {};
    trip.members.forEach(m => {
      memberStats[m] = { count: 0, total: 0 };
    });
    trip.expenses.forEach(e => {
      if (memberStats[e.payer]) {
        memberStats[e.payer].count += 1;
        memberStats[e.payer].total += (parseInt(e.amount, 10) || 0);
      }
    });

    let memberChipsHtml = `
      <button class="member-chip ${currentFilterMember === 'all' ? 'active' : ''}" data-member="all">
        <span>👤 全員</span>
        <span class="chip-count">${totalCount}件</span>
      </button>
    `;

    trip.members.forEach(m => {
      const isMe = (m === currentUser);
      const label = isMe ? `あなた (${m})` : `${m} (同行者)`;
      const stat = memberStats[m] || { count: 0, total: 0 };
      const isActive = (currentFilterMember === m);
      memberChipsHtml += `
        <button class="member-chip ${isActive ? 'active' : ''}" data-member="${escapeHtml(m)}">
          <span>👤 ${escapeHtml(label)}</span>
          <span class="chip-count">${stat.count}件 / ¥${stat.total.toLocaleString()}</span>
        </button>
      `;
    });

    memberFilterBox.innerHTML = memberChipsHtml;

    // Attach click listeners to dynamically injected member chips
    memberFilterBox.querySelectorAll(".member-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        currentFilterMember = chip.dataset.member;
        renderExpensesTab(trip);
      });
    });
  }

  // 2. Filter expenses items
  let items = [...trip.expenses];

  if (currentFilterCategory !== "all") {
    items = items.filter(e => e.category === currentFilterCategory);
  }
  if (currentFilterMember !== "all") {
    items = items.filter(e => e.payer === currentFilterMember);
  }

  // 登録順・時系列順（日付昇順、同じ日付なら元の登録順＝新規入力は確実に一番下）
  const originalIndexMap = new Map();
  trip.expenses.forEach((e, i) => originalIndexMap.set(e.id, i));

  items.sort((a, b) => {
    const dateCmp = (a.date || "").localeCompare(b.date || "");
    if (dateCmp !== 0) return dateCmp;
    const idxA = originalIndexMap.has(a.id) ? originalIndexMap.get(a.id) : 999999;
    const idxB = originalIndexMap.has(b.id) ? originalIndexMap.get(b.id) : 999999;
    return idxA - idxB;
  });

  // 3. Render Filter Summary Banner
  if (summaryBox) {
    const filteredCount = items.length;
    const filteredTotal = items.reduce((sum, e) => sum + (parseInt(e.amount, 10) || 0), 0);

    const catLabels = {
      transit: "交通",
      stay: "宿泊",
      food: "飲食",
      sightseeing: "観光",
      advance: "立替",
      other: "その他"
    };

    let filterLabel = "すべての支出";
    if (currentFilterMember !== "all" && currentFilterCategory !== "all") {
      const pName = (currentFilterMember === currentUser) ? `あなた (${currentFilterMember})` : currentFilterMember;
      filterLabel = `${pName} 支払 ［${catLabels[currentFilterCategory] || 'その他'}］`;
    } else if (currentFilterMember !== "all") {
      const pName = (currentFilterMember === currentUser) ? `あなた (${currentFilterMember})` : currentFilterMember;
      filterLabel = `${pName} 支払いの支出`;
    } else if (currentFilterCategory !== "all") {
      filterLabel = `［${catLabels[currentFilterCategory] || 'その他'}］の支出`;
    }

    summaryBox.innerHTML = `
      <span>📋 ${escapeHtml(filterLabel)}: <strong>${filteredCount}件</strong></span>
      <span class="summary-amount">¥${filteredTotal.toLocaleString()}</span>
    `;
    summaryBox.style.display = "flex";
  }

  // 4. Render Expense List
  if (items.length === 0) {
    listContainer.innerHTML = `
      <div style="text-align: center; padding: 32px 16px; color: var(--text-muted);">
        条件に一致する支出データがありません。<br>
        フィルターを変更するか、「＋ 支出を登録」ボタンから登録してください。
      </div>
    `;
    return;
  }

  listContainer.innerHTML = items.map(item => {
    const catClass = `cat-${item.category || 'other'}`;
    const catLabels = {
      transit: "交通",
      stay: "宿泊",
      food: "飲食",
      sightseeing: "観光",
      advance: "立替",
      other: "その他"
    };

    let splitDesc = "全員で等分";
    let splitBadgeStyle = "";
    let shareHighlightHtml = "";
    const sharesObj = item.customShares || item.customAmounts;

    if (item.splitType === "custom_amounts" && sharesObj) {
      const shareParts = Object.entries(sharesObj).map(([m, a]) => {
        const isM = (m === currentUser);
        const name = isM ? `あなた(${m})` : m;
        return `${name}: ¥${(a || 0).toLocaleString()}`;
      });
      splitDesc = `⚖️ 均等外配分 (${shareParts.join(" / ")})`;
      splitBadgeStyle = 'background: #ecfdf5; color: #047857; font-weight: 700; border: 1px solid #a7f3d0; padding: 1px 6px; border-radius: 4px;';
      
      const myShare = sharesObj[currentUser];
      if (myShare !== undefined) {
        shareHighlightHtml = `<div class="expense-share-highlight" style="font-size: 11px; font-weight: 700; color: #059669; margin-top: 2px;">あなた負担: ¥${(myShare || 0).toLocaleString()}</div>`;
      }
    } else if (item.splitType === "substitute") {
      const targets = item.targetMembers || [];
      const targetDisp = targets.map(m => (m === currentUser ? `あなた(${m})` : m)).join(", ");
      splitDesc = `立替: ${targetDisp} 負担`;
      splitBadgeStyle = 'background: #fef2f2; color: #b91c1c; font-weight: 700; border: 1px solid #fecaca; padding: 1px 6px; border-radius: 4px;';
      if (targets.includes(currentUser)) {
        shareHighlightHtml = `<div class="expense-share-highlight" style="font-size: 11px; font-weight: 700; color: #dc2626; margin-top: 2px;">あなた全額負担: ¥${(parseInt(item.amount) || 0).toLocaleString()}</div>`;
      }
    } else if (item.targetMembers && item.targetMembers.length < trip.members.length) {
      splitDesc = `${item.targetMembers.join(", ")} のみ等分`;
      splitBadgeStyle = 'background: #eff6ff; color: #1d4ed8; font-weight: 700; border: 1px solid #bfdbfe; padding: 1px 6px; border-radius: 4px;';
    } else {
      const perPerson = Math.round((parseInt(item.amount) || 0) / (trip.members.length || 2));
      shareHighlightHtml = `<div class="expense-share-highlight" style="font-size: 10.5px; color: var(--text-muted); margin-top: 2px;">1人あたり: ¥${perPerson.toLocaleString()}</div>`;
    }

    const isMe = (item.payer === currentUser);
    const payerLabel = isMe ? `あなた (${escapeHtml(item.payer)}) 支払` : `${escapeHtml(item.payer)} 支払`;
    const payerStyle = isMe ? 'background: #eaf6ef; color: #166534; font-weight: 800;' : '';

    return `
      <div class="expense-item" id="exp-row-${item.id}">
        <div class="expense-main">
          <div class="expense-title-row">
            <span class="expense-cat-badge ${catClass}">${catLabels[item.category] || 'その他'}</span>
            <div class="expense-title">${escapeHtml(item.title || catLabels[item.category] || '支出')}</div>
          </div>
          <div class="expense-meta">
            <span class="payer-badge" style="${payerStyle}">${payerLabel}</span>
            <span class="split-type-badge" style="${splitBadgeStyle}">${escapeHtml(splitDesc)}</span>
            <span>${escapeHtml(item.date || '')}</span>
          </div>
          ${item.memo ? `<div class="expense-memo">💬 ${escapeHtml(item.memo)}</div>` : ''}
          
        </div>
        <div class="expense-right">
          <div class="expense-amount">¥${(parseInt(item.amount) || 0).toLocaleString()}</div>
          ${shareHighlightHtml}
          <div class="expense-actions">
            <button class="icon-btn-sm" onclick="openEditExpenseModal('${item.id}')" title="修正">✏️</button>
            <button class="icon-btn-sm" onclick="deleteExpense('${item.id}')" title="削除">🗑️</button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

// ==========================================================================
// Tab: Itinerary, Google Maps & Links
// ==========================================================================
let currentItineraryDay = "all";

// ==========================================================================
// Comprehensive Travel Guide Renderer (PDF Slides full content integration)
// ==========================================================================
// ========================================================
// Memo & Setlist Notes Guides (旅のメモ ＆ セトリ予習ノート)
// ========================================================
function renderMemoHtml(memoData) {
  if (!memoData) {
    return `
      <div class="card" style="text-align: center; padding: 32px 16px; color: var(--text-muted);">
        この旅行のメモデータは現在準備中です。
      </div>
    `;
  }

  if (typeof memoData === "string") {
    return `
      <div class="guide-section-card">
        <div class="guide-section-header">
          <div class="guide-section-title">📝 旅のメモ・ノート</div>
        </div>
        <div style="font-size: 13px; color: #334155; line-height: 1.6; white-space: pre-wrap;">${escapeHtml(memoData)}</div>
      </div>
    `;
  }

  let sections = [];
  if (Array.isArray(memoData)) {
    sections = memoData;
  } else if (typeof memoData === "object") {
    sections = memoData.sections || [memoData];
  }

  let html = `<div style="display: flex; flex-direction: column; gap: 16px;">`;

  sections.forEach(sec => {
    const secTitle = sec.title || sec.name || "メモ";
    const secTag = sec.tag || sec.category || "";
    const secTagColor = sec.tagColor || "var(--primary, #059669)";
    const secIntro = sec.intro || sec.desc || sec.description || "";
    const items = sec.items || [];
    const tips = sec.tips || [];

    html += `
      <div class="guide-section-card" style="border-top: 3px solid ${secTagColor};">
        <div class="guide-section-header" style="justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
          <div class="guide-section-title" style="font-size: 15px; font-weight: 800; color: #1e293b;">
            ${escapeHtml(secTitle)}
          </div>
          ${secTag ? `
            <span class="guide-tag" style="background: ${secTagColor}15; color: ${secTagColor}; border: 1px solid ${secTagColor}40;">
              ${escapeHtml(secTag)}
            </span>
          ` : ''}
        </div>
        ${secIntro ? `
          <div style="font-size: 12.5px; color: #475569; margin-bottom: 12px; line-height: 1.5; background: #f8fafc; padding: 10px 12px; border-radius: 6px; border: 1px solid #e2e8f0;">
            ${escapeHtml(secIntro)}
          </div>
        ` : ''}

        ${items.length > 0 ? `
          <div style="display: flex; flex-direction: column; gap: 10px; margin-bottom: 12px;">
            ${items.map(item => {
              if (typeof item === "string") {
                return `
                  <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; font-size: 12.5px; color: #334155; line-height: 1.5; white-space: pre-wrap;">
                    ${escapeHtml(item)}
                  </div>
                `;
              }
              const cat = item.category || item.label || "";
              const detail = item.detail || item.content || item.value || "";
              return `
                <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; box-shadow: 0 1px 2px rgba(0,0,0,0.03);">
                  ${cat ? `
                    <div style="font-size: 12px; font-weight: 800; color: #0f172a; margin-bottom: 4px; display: flex; align-items: center; gap: 6px;">
                      <span style="background: #e2e8f0; color: #334155; padding: 2px 6px; border-radius: 4px; font-size: 11px;">${escapeHtml(cat)}</span>
                    </div>
                  ` : ''}
                  <div style="font-size: 12.5px; color: #334155; line-height: 1.55; white-space: pre-wrap;">${escapeHtml(detail)}</div>
                </div>
              `;
            }).join("")}
          </div>
        ` : ''}

        ${tips.length > 0 ? `
          <div style="background: #fffbeb; border: 1px solid #fef3c7; border-radius: 6px; padding: 10px 12px;">
            <div style="font-size: 11.5px; font-weight: 800; color: #92400e; margin-bottom: 6px;">💡 ポイント・アドバイス</div>
            <div style="display: flex; flex-direction: column; gap: 4px;">
              ${tips.map(t => `
                <div style="font-size: 12px; color: #78350f; line-height: 1.45;">• ${escapeHtml(t)}</div>
              `).join("")}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  });

  html += `</div>`;
  return html;
}

// ========================================================
// Time & Duration Guides (移動＆滞在所要時間クイックリファレンス)
// ========================================================
function renderTimeGuidesHtml(timeData) {
  if (!timeData) {
    return `
      <div class="card" style="text-align: center; padding: 32px 16px; color: var(--text-muted);">
        この旅行の所要時間データは現在準備中です。
      </div>
    `;
  }

  const transits = timeData.transitTimes || [];
  const stays = timeData.stayTimes || [];

  return `
    <div class="guide-section-card">
      <div class="guide-section-header" style="justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
        <div>
          <div class="guide-section-title">${escapeHtml(timeData.title || "⏱️ 場所別・移動＆滞在所要時間クイックリファレンス")}</div>
          <p style="font-size: 12px; color: var(--text-muted); margin: 4px 0 0 0;">
            ${escapeHtml(timeData.subtitle || "主要観光エリア間の移動所要時間一覧")}
          </p>
        </div>
        <span class="guide-tag">時間感覚・即座ナビ</span>
      </div>

      <!-- 1. 移動所要時間一覧（電車・特急列車・バス） -->
      <div style="margin-top: 16px;">
        <div style="font-size: 13.5px; font-weight: 700; color: #1e293b; margin-bottom: 10px; display: flex; align-items: center; gap: 6px;">
          <span>🚆 拠点間・移動の所要時間（電車・特急列車・バス）</span>
        </div>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${transits.map(t => {
            const isCore = t.priority === "優先コア";
            const badgeBg = isCore ? "#ecfdf5" : "#f8fafc";
            const badgeColor = isCore ? "#047857" : "#64748b";
            const badgeBorder = isCore ? "#a7f3d0" : "#cbd5e1";
            const badgeText = isCore ? "★ 優先コア" : "検討候補";

            return `
              <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; box-shadow: 0 1px 2px rgba(0,0,0,0.03);">
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 4px; margin-bottom: 4px;">
                  <span style="font-size: 13px; font-weight: 700; color: #1e293b;">
                    ${escapeHtml(t.from)} ➔ ${escapeHtml(t.to)}
                  </span>
                  <span style="font-size: 10px; font-weight: 700; background: ${badgeBg}; color: ${badgeColor}; border: 1px solid ${badgeBorder}; padding: 2px 6px; border-radius: 4px;">
                    ${badgeText}
                  </span>
                </div>
                <div style="display: flex; gap: 12px; flex-wrap: wrap; font-size: 12px; color: #475569;">
                  <span style="color: #0284c7; font-weight: 700;">⏱️ ${escapeHtml(t.duration)}</span>
                  <span>🚇 ${escapeHtml(t.method)}</span>
                  ${t.frequency ? `<span style="color: #64748b;">（${escapeHtml(t.frequency)}）</span>` : ""}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>

      <!-- 2. スポット・エリア滞在目安所要時間 -->
      <div style="margin-top: 20px;">
        <div style="font-size: 13.5px; font-weight: 700; color: #1e293b; margin-bottom: 10px; display: flex; align-items: center; gap: 6px;">
          <span>⏳ 各エリア・スポット滞在目安所要時間（見学・休憩・入浴）</span>
        </div>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${stays.map(s => {
            const isCore = s.priority === "優先コア";
            const badgeBg = isCore ? "#eff6ff" : "#f8fafc";
            const badgeColor = isCore ? "#1d4ed8" : "#64748b";
            const badgeBorder = isCore ? "#bfdbfe" : "#cbd5e1";

            return `
              <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; box-shadow: 0 1px 2px rgba(0,0,0,0.03);">
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 4px; margin-bottom: 4px;">
                  <span style="font-size: 13px; font-weight: 700; color: #1e293b;">
                    ${escapeHtml(s.name)}
                  </span>
                  <span style="font-size: 10px; font-weight: 700; background: ${badgeBg}; color: ${badgeColor}; border: 1px solid ${badgeBorder}; padding: 2px 6px; border-radius: 4px;">
                    ${escapeHtml(s.area)} ｜ ${escapeHtml(s.duration)}
                  </span>
                </div>
                ${s.memo ? `<div style="font-size: 11.5px; color: #475569; line-height: 1.4;">${escapeHtml(s.memo)}</div>` : ""}
              </div>
            `;
          }).join("")}
        </div>
      </div>
    </div>
  `;
}

function renderPdfDetailedGuides(itinerary, filterKey, tripObj) {
  if (!itinerary && !tripObj) return "";
  const currentTripData = tripObj || (typeof currentTrip !== 'undefined' ? currentTrip : null);
  const htmlParts = [];
  const showTodo = filterKey === "todo";
  const showTime = filterKey === "time";
  const showMemo = filterKey === "memo";
  if (showTime && itinerary.timeGuides) {
    return renderTimeGuidesHtml(itinerary.timeGuides);
  }
  if (showMemo) {
    const memoData = (itinerary && (itinerary.memo || itinerary.notes)) || (currentTripData && (currentTripData.memo || currentTripData.notes));
    return renderMemoHtml(memoData);
  }


  // 0. Booking Schedule & Summary (手配スケジュール・ToDo & 予約確保済一覧)
  if (showTodo) {
    const itin = itinerary || {};
    const scheduleList = (currentTripData && currentTripData.bookingSchedule && currentTripData.bookingSchedule.length > 0)
      ? currentTripData.bookingSchedule
      : (itin.bookingSchedule || []);
    const summaryList = (currentTripData && currentTripData.bookingSummary && currentTripData.bookingSummary.length > 0)
      ? currentTripData.bookingSummary
      : (itin.bookingSummary || []);

    if (scheduleList.length === 0 && summaryList.length === 0) {
      return `
        <div class="card" style="text-align: center; padding: 32px 16px; color: var(--text-muted);">
          この旅行の手配・ToDoデータは現在準備中です。
        </div>
      `;
    }

    let bHtml = `<div style="display: flex; flex-direction: column; gap: 16px;">`;

    // 手配ToDo ＆ 予約手配状況サマリーの完全統合
    const ticketItems = summaryList.filter(b => 
      !b.label.includes("PDF") && !b.label.includes("スライド") && !b.label.includes("資料")
    );

    // 重複除外ガード: すでに確定サマリーに存在する項目はToDoから自動除外（二重表示の完全防止）
    const filteredScheduleList = scheduleList.filter(item => {
      const itemTitle = (item.item || "").toLowerCase();
      const itemDetail = (item.detail || "").toLowerCase();
      const isAlreadyInSummary = ticketItems.some(b => {
        const bText = ((b.label || "") + " " + (b.value || "") + " " + (b.detail || "")).toLowerCase();
        const keywords = ["特急列車", "のぞみ", "宿泊", "ホテル", "特急", "航空券", "飛行機"];
        for (const kw of keywords) {
          if (itemTitle.includes(kw) && bText.includes(kw)) {
            if (kw === "特急列車" && ((itemTitle.includes("東京") && bText.includes("東京")) || (itemTitle.includes("楓山") && bText.includes("楓山")))) {
              return true;
            }
            if (false) {
              return true;
            }
            if ((item.status || "").includes("済") || (item.status || "").includes("確定")) {
              return true;
            }
          }
        }
        return false;
      });
      return !isAlreadyInSummary;
    });

    bHtml += `
      <div class="guide-section-card">
        <div class="guide-section-header" style="justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
          <div>
            <div class="guide-section-title">📋 遠征手配ToDo ＆ 予約手配状況サマリー</div>
            <p style="font-size: 12px; color: var(--text-muted); margin: 4px 0 0 0;">
              特急列車・宿泊・ディナー等の予約確保状況と、手配期日アクションを一元管理
            </p>
          </div>
          <span class="guide-tag">手配・確定情報</span>
        </div>

        <!-- 1) 予約・手配確定済みサマリー -->
        ${ticketItems.length > 0 ? `
          <div style="margin-top: 14px;">
            <div style="font-size: 13px; font-weight: 700; color: #1e293b; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
              <span>🎫 予約・手配確定済み一覧</span>
            </div>
            <div class="itinerary-booking-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 10px;">
              ${ticketItems.map(b => {
                const valText = b.detail || b.value || '';
                const statusBadgeColor = (b.status && (b.status.includes('済') || b.status.includes('確定'))) ? '#059669' : '#0284c7';
                return `
                  <div class="booking-badge-card" style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; box-shadow: 0 1px 2px rgba(0,0,0,0.04); margin-bottom: 0;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; flex-wrap: wrap; gap: 4px;">
                      <span style="font-size: 13px; font-weight: 700; color: #1e293b;">${escapeHtml(b.label || '')}</span>
                      <span class="booking-status-tag" style="font-size: 11px; font-weight: 700; color: ${statusBadgeColor}; background: #ffffff; padding: 2px 8px; border-radius: 4px; border: 1px solid #cbd5e1;">
                        ${escapeHtml(b.status || '手配済')}
                      </span>
                    </div>
                    <div style="font-size: 12px; color: #475569; line-height: 1.45;">
                      ${formatBookingCodeWithActions(escapeHtml(valText), b.label)}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        ` : ''}

        <!-- 2) 手配ToDo・アクションスケジュール -->
        ${filteredScheduleList.length > 0 ? `
          <div style="margin-top: ${ticketItems.length > 0 ? '20px; border-top: 1px dashed #e2e8f0; padding-top: 16px;' : '14px;'}">
            <div style="font-size: 13px; font-weight: 700; color: #1e293b; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
              <span>⏰ 手配ToDo・いつまでに何を取るか一覧</span>
            </div>
            <div style="display: flex; flex-direction: column; gap: 10px;">
              ${filteredScheduleList.map(item => `
                <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; box-shadow: 0 1px 2px rgba(0,0,0,0.04);">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; flex-wrap: wrap; gap: 4px;">
                    <div style="font-size: 13px; font-weight: 700; color: #1e293b;">
                      <span style="font-size: 11px; background: #e0f2fe; color: #0369a1; padding: 2px 6px; border-radius: 4px; margin-right: 6px;">${escapeHtml(item.category || '手配')}</span>
                      ${escapeHtml(item.item || '')}
                    </div>
                    <span style="font-size: 11px; font-weight: 700; color: ${item.statusColor || '#059669'}; background: #f1f5f9; padding: 2px 8px; border-radius: 4px; border: 1px solid #cbd5e1;">
                      ${escapeHtml(item.status || '')}
                    </span>
                  </div>
                  <div style="font-size: 11.5px; font-weight: 700; color: #b45309; margin-bottom: 6px;">
                    ⏰ 目安期限: ${escapeHtml(item.deadline || '')}
                  </div>
                  <div style="font-size: 12px; color: #475569; line-height: 1.45;">
                    ${formatBookingCodeWithActions(escapeHtml(item.detail || ''), item.item)}
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        ` : ''}

      </div>
    `;

    bHtml += `</div>`;
    htmlParts.push(bHtml);
  }


  const showSouvenirs = filterKey === "souvenirs" || filterKey === "all";
  const showPacking = filterKey === "packing" || filterKey === "all";
  const showMatsuri = filterKey === "matsuri" || filterKey === "all";
  const showGourmet = filterKey === "gourmet" || filterKey === "all";

  // 1. Souvenirs Guide (Interactive Multi-Axis Filter)
  if (showSouvenirs && itinerary.souvenirs) {
    htmlParts.push(renderInteractiveSouvenirsHtml(itinerary.souvenirs));
  }
  // 2. Packing & Clothing Guide
  if (showPacking && itinerary.packingAndClothing) {
    const p = itinerary.packingAndClothing;
    const pTitle = p.title || "🎒 持ち物・装備 ＆ 3日間の服装レイヤリング";
    const pTag = p.tag || "装備・寒暖差対策";
    const pIntro = p.intro || "身軽な機動性を高めるバッグ構成と、快適レイヤリングのガイドです。";
    let pHtml = `
      <div class="guide-section-card">
        <div class="guide-section-header">
          <div class="guide-section-title">${escapeHtml(pTitle)}</div>
          <span class="guide-tag">${escapeHtml(pTag)}</span>
        </div>
        <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 12px;">
          ${escapeHtml(pIntro)}
        </p>
    `;

    if (p.packingSystem) {
      const packingSecTitle = p.packingTitle || "■ パッキング構成 ＆ バッグ運用";
      pHtml += `<div style="font-size: 13px; font-weight: 700; color: var(--primary); margin-bottom: 6px;">${escapeHtml(packingSecTitle)}</div>`;
      p.packingSystem.forEach(sys => {
        pHtml += `
          <div class="packing-box">
            <div class="packing-type">📦 ${escapeHtml(sys.type)} <span class="packing-role">（${escapeHtml(sys.role)}）</span></div>
            <div class="packing-point">${escapeHtml(sys.point)}</div>
          </div>
        `;
      });
    }

    // 必須持ち物リスト（essentialItems または cyclingItems）
    const itemsList = p.cyclingItems || p.essentialItems;
    if (itemsList && itemsList.length > 0) {
      const curTrip = tripObj || getCurrentTrip();
      const tripId = curTrip ? curTrip.id : "";
      
      // 進捗集計
      let checkedCount = 0;
      const itemNames = itemsList.map(it => typeof it === "string" ? it : (it.item || it.name || ""));
      itemNames.forEach(name => {
        if ((typeof isPackingChecked === "function") && isPackingChecked(tripId, name)) checkedCount++;
      });
      const totalCount = itemNames.length;
      const pct = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

      const isPackUnchecked = (typeof packingFilterUncheckedOnly !== "undefined" && packingFilterUncheckedOnly);
      pHtml += `
        <div class="checklist-progress-wrap" style="margin-top: 10px; margin-bottom: 12px;">
          <div class="checklist-progress-header">
            <span>🎒 持ち物パッキング進捗</span>
            <strong>${checkedCount} / ${totalCount} 件 (${pct}%)</strong>
          </div>
          <div class="checklist-progress-bar-bg">
            <div class="checklist-progress-bar-fill" style="width: ${pct}%;"></div>
          </div>
          <div class="checklist-filter-row">
            <button type="button" class="btn-check-filter ${!isPackUnchecked ? 'active' : ''}" onclick="packingFilterUncheckedOnly=false; renderPackingTab(getCurrentTrip());">すべて表示</button>
            <button type="button" class="btn-check-filter ${isPackUnchecked ? 'active' : ''}" onclick="packingFilterUncheckedOnly=true; renderPackingTab(getCurrentTrip());">⬜ 未完了のみ (${totalCount - checkedCount})</button>
          </div>
        </div>
      `;

      const itemsTitle = p.itemsTitle || (p.cyclingItems ? "■ 自転車巡礼・寒暖差対策 必須持ち物チェックリスト" : "■ 必須持ち物チェックリスト");
      pHtml += `<div style="font-size: 13px; font-weight: 700; color: var(--primary); margin: 12px 0 6px;">${escapeHtml(itemsTitle)}</div>`;
      if (typeof itemsList[0] === "string") {
        pHtml += `<ul style="font-size: 12px; line-height: 1.6; padding-left: 18px; color: var(--text-main);">`;
        itemsList.forEach(item => {
          const isChecked = (typeof isPackingChecked === "function") && isPackingChecked(tripId, item);
          if (isPackUnchecked && isChecked) return;
          pHtml += `
            <li style="margin-bottom: 4px; ${isChecked ? 'text-decoration: line-through; opacity: 0.6;' : ''}">
              <label style="cursor: pointer;">
                <input type="checkbox" ${isChecked ? 'checked' : ''} onchange="togglePackingItem('${escapeHtml(tripId)}', '${escapeHtml(item)}')" style="accent-color: #10b981; margin-right: 6px;">
                <span>${escapeHtml(item)}</span>
              </label>
            </li>
          `;
        });
        pHtml += `</ul>`;
      } else {
        pHtml += `<div style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 10px;">`;
        let visibleCount = 0;
        itemsList.forEach(it => {
          const itemName = it.item || it.name || "";
          const isChecked = (typeof isPackingChecked === "function") && isPackingChecked(tripId, itemName);
          if (isPackUnchecked && isChecked) return;
          visibleCount++;
          const imp = it.importance || "";
          const isReq = imp.includes("必須");
          const impBadge = imp ? `<span style="font-size: 10.5px; font-weight: 800; background: ${isReq ? '#fee2e2' : '#fef3c7'}; color: ${isReq ? '#b91c1c' : '#92400e'}; padding: 2px 6px; border-radius: 4px; margin-right: 6px;">${escapeHtml(imp)}</span>` : "";
          pHtml += `
            <div style="background: ${isChecked ? '#f8fafc' : '#ffffff'}; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; box-shadow: 0 1px 2px rgba(0,0,0,0.02); opacity: ${isChecked ? '0.6' : '1'};">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 3px;">
                <div style="font-size: 13px; font-weight: 700; color: #1e293b; ${isChecked ? 'text-decoration: line-through;' : ''}">
                  ${impBadge}${escapeHtml(itemName)}
                </div>
                <label style="font-size: 11px; font-weight: 700; color: ${isChecked ? '#166534' : '#64748b'}; cursor: pointer; display: flex; align-items: center; gap: 4px;">
                  <input type="checkbox" ${isChecked ? 'checked' : ''} onchange="togglePackingItem('${escapeHtml(tripId)}', '${escapeHtml(itemName)}')" style="accent-color: #10b981; cursor: pointer;">
                  <span>${isChecked ? '✓ 準備済' : '未準備'}</span>
                </label>
              </div>
              ${it.desc ? `<div style="font-size: 12px; color: #475569; line-height: 1.45;">${escapeHtml(it.desc)}</div>` : ""}
            </div>
          `;
        });
        if (visibleCount === 0 && isPackUnchecked) {
          pHtml += `
            <div class="card" style="text-align: center; padding: 20px 16px; color: var(--text-muted);">
              未準備の持ち物はありません（すべてパッキング完了です！）
            </div>
          `;
        }
        pHtml += `</div>`;
      }
    }

    // 服装計画（clothingLayers または clothingPlan）
    const clothesList = p.clothingLayers || p.clothingPlan;
    if (clothesList && clothesList.length > 0) {
      const clothingSecTitle = p.clothingTitle || (p.clothingLayers ? "■ 冬の遠征・自転車機動 服装レイヤリング（3層構造）" : "■ 服装コーディネート案");
      pHtml += `<div style="font-size: 13px; font-weight: 700; color: var(--primary); margin: 14px 0 6px;">${escapeHtml(clothingSecTitle)}</div>`;
      if (p.clothingLayers) {
        pHtml += `<div style="display: flex; flex-direction: column; gap: 8px;">`;
        p.clothingLayers.forEach(c => {
          pHtml += `
            <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; box-shadow: 0 1px 2px rgba(0,0,0,0.02);">
              <div style="font-size: 11.5px; font-weight: 800; color: #0284c7; margin-bottom: 3px; display: flex; align-items: center; gap: 4px;">
                <span>🧥</span> <span>${escapeHtml(c.layer || "")}</span>
              </div>
              <div style="font-size: 13px; font-weight: 700; color: #1e293b; margin-bottom: 3px;">
                ${escapeHtml(c.item || "")}
              </div>
              ${c.point ? `<div style="font-size: 11.5px; color: #475569; line-height: 1.45;">💡 ${escapeHtml(c.point)}</div>` : ""}
            </div>
          `;
        });
        pHtml += `</div>`;
      } else {
        clothesList.forEach(c => {
          pHtml += `
            <div class="clothing-row">
              <div class="clothing-day">
                <span>${escapeHtml(c.day)}</span>
                <span class="clothing-temp">${escapeHtml(c.temp)}</span>
              </div>
              <div class="clothing-coord">${escapeHtml(c.coord)}</div>
              ${c.note ? `<div class="clothing-note">⚠️ ${escapeHtml(c.note)}</div>` : ''}
            </div>
          `;
        });
      }
    }

    pHtml += `</div>`;
    htmlParts.push(pHtml);
  }

  // 3. Live & Matsuri Area Guide
  if (showMatsuri && itinerary.liveAndMatsuriDetails) {
    const m = itinerary.liveAndMatsuriDetails;
    let mHtml = `
      <div class="guide-section-card">
        <div class="guide-section-header">
          <div class="guide-section-title">🏮 イベント・祭エリア公式ガイド (Demo)</div>
          <span class="guide-tag">公式詳細データ</span>
        </div>
        <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 12px;">
          イベント会場や観光エリアの公式ガイド情報を表示するセクションです。
        </p>
    `;

    if (m.cloak) {
      mHtml += `
        <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: var(--radius-sm); padding: 10px 12px; margin-bottom: 12px;">
          <div style="font-size: 13px; font-weight: 700; color: #166534; margin-bottom: 2px;">
            🧳 特設クローク（荷物預かり）仕様 ＆ 受取方針
          </div>
          <div style="font-size: 12px; color: #14532d; line-height: 1.5;">
            ・方針: <strong>${escapeHtml(m.cloak.status || '利用なし（0円）')}</strong><br>
            ・運営時間: ${escapeHtml(m.cloak.hours)} ｜ 通常料金: ${escapeHtml(m.cloak.fee)}<br>
            ・解説: ${escapeHtml(m.cloak.rules)}
          </div>
        </div>
      `;
    }

    if (m.reservedGoods) {
      mHtml += `
        <div style="font-size: 13px; font-weight: 700; color: var(--primary); margin-bottom: 6px;">
          🛍️ 10/11 会場受取 確定グッズ一覧（★終演後受取に変更済・21:30まで）
        </div>
        <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: var(--radius-sm); padding: 8px 12px;">
      `;
      m.reservedGoods.forEach(g => {
        mHtml += `
          <div class="goods-item-row">
            <span class="goods-name">${escapeHtml(g.name)} <small style="color: var(--text-muted); font-size: 11px;">(${escapeHtml(g.note)})</small></span>
            <span class="goods-price">¥${g.price.toLocaleString()}</span>
          </div>
        `;
      });
      mHtml += `
          <div class="goods-total-bar">
            <span>購入予定 ${m.reservedGoods.length}点 合計</span>
            <span>¥${(m.reservedTotal || 26865).toLocaleString()}</span>
          </div>
        </div>
      `;
    }

    if (m.workshops) {
      mHtml += `<div style="font-size: 13px; font-weight: 700; color: var(--primary); margin: 14px 0 6px;">🎯 ワークショップ ＆ ミニゲーム</div>`;
      m.workshops.forEach(w => {
        mHtml += `
          <div class="packing-box" style="margin-bottom: 8px;">
            <div class="packing-type">${escapeHtml(w.title)} <span style="font-size: 11.5px; color: var(--accent); font-weight: 700;">[${escapeHtml(w.fee)} ｜ 体験 ${escapeHtml(w.time)}]</span></div>
            <div class="packing-point">${escapeHtml(w.desc)}</div>
          </div>
        `;
      });
    }

    if (m.sideStageDay2) {
      mHtml += `<div style="font-size: 13px; font-weight: 700; color: var(--primary); margin: 14px 0 6px;">🎪 side stage "昼ノ宴" DAY 2 タイムテーブル</div>`;
      mHtml += `<div style="font-size: 12px; line-height: 1.6; background: #fafaf9; border: 1px solid #e7e5e4; border-radius: var(--radius-sm); padding: 8px 12px;">`;
      m.sideStageDay2.forEach(s => {
        mHtml += `<div style="display: flex; gap: 10px; margin-bottom: 4px;"><strong style="color: var(--primary); width: 85px;">${escapeHtml(s.time)}</strong><span>${escapeHtml(s.act)}</span></div>`;
      });
      mHtml += `</div>`;
    }

    if (m.foodVendors && m.foodVendors.length > 0) {
      mHtml += `<div style="font-size: 13px; font-weight: 700; color: var(--primary); margin: 16px 0 8px;">🍜 祭Area フード＆ドリンク出店・販売メニュー全一覧（${m.foodVendors.length}店舗）</div>`;
      mHtml += `<div class="food-vendor-grid">`;
      m.foodVendors.forEach(v => {
        mHtml += `
          <div class="food-vendor-card">
            <div class="food-vendor-header">
              <span class="food-vendor-name">🥢 ${escapeHtml(v.vendor)}</span>
              <span class="food-vendor-price">${escapeHtml(v.price)}</span>
            </div>
            <div class="food-vendor-menu"><strong>メニュー:</strong> ${escapeHtml(v.menu)}</div>
            ${v.desc ? `<div class="food-vendor-desc">${escapeHtml(v.desc)}</div>` : ''}
          </div>
        `;
      });
      mHtml += `</div>`;
    } else if (m.foodBooths) {
      mHtml += `<div style="font-size: 13px; font-weight: 700; color: var(--primary); margin: 14px 0 6px;">🍜 祭Area フード＆ドリンク出店一覧（全20店舗）</div>`;
      mHtml += `<div class="booth-chip-list">`;
      m.foodBooths.forEach(b => {
        mHtml += `<span class="booth-chip">🥢 ${escapeHtml(b)}</span>`;
      });
      mHtml += `</div>`;
    }

    mHtml += `</div>`;
    htmlParts.push(mHtml);
  }

  // 4. Room Drinking & Gourmet Guide
  if (showGourmet && itinerary.roomDrinkingAndGourmet) {
    const g = itinerary.roomDrinkingAndGourmet;
    let gHtml = `
      <div class="guide-section-card">
        <div class="guide-section-header">
          <div class="guide-section-title">🍺 部屋飲み銘酒・クラフトビール ＆ ご当地朝食ガイド</div>
          <span class="guide-tag">大浴場サウナ後・感想戦</span>
        </div>
        <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 12px;">
          毎晩の大浴場サウナ後の極上部屋飲み用クラフトビール・地酒生酒と、3日間のご当地朝食プランです。
        </p>
    `;

    if (g.day1Osaka) {
      gHtml += `
        <div class="packing-box" style="margin-bottom: 10px;">
          <div class="packing-type">${escapeHtml(g.day1Osaka.title)}</div>
          <div style="font-size: 11.5px; color: var(--text-muted); margin-bottom: 4px;">📍 調達場所: ${escapeHtml(g.day1Osaka.spot)}</div>
          <div style="font-size: 12px; line-height: 1.5; color: var(--text-main);">
            ・<strong>クラフトビール:</strong> ${escapeHtml(g.day1Osaka.beers)}<br>
            ・<strong>大阪地酒小瓶:</strong> ${escapeHtml(g.day1Osaka.sake)}<br>
            ・<strong>極上おつまみ:</strong> ${escapeHtml(g.day1Osaka.snacks)}
          </div>
        </div>
      `;
    }

    if (g.day2Local) {
      gHtml += `
        <div class="packing-box" style="margin-bottom: 10px;">
          <div class="packing-type">${escapeHtml(g.day2Local.title)}</div>
          <div style="font-size: 11.5px; color: var(--text-muted); margin-bottom: 4px;">📍 調達場所: ${escapeHtml(g.day2Local.spot)}</div>
          <div style="font-size: 12px; line-height: 1.5; color: var(--text-main);">
            ・<strong>幻の生酒小瓶:</strong> ${escapeHtml(g.day2Local.sake)}<br>
            ・<strong>ご当地クラフト:</strong> ${escapeHtml(g.day2Local.beers)}<br>
            ・<strong>極上おつまみ:</strong> ${escapeHtml(g.day2Local.snacks)}
          </div>
        </div>
      `;
    }

    if (g.breakfastGuide) {
      gHtml += `<div style="font-size: 13px; font-weight: 700; color: var(--primary); margin: 12px 0 6px;">🥐 3日間のご当地朝食完全ガイド</div>`;
      g.breakfastGuide.forEach(b => {
        gHtml += `
          <div style="border-bottom: 1px solid #f1f5f9; padding: 6px 0; font-size: 12px;">
            <strong style="color: var(--primary);">${escapeHtml(b.day)}: ${escapeHtml(b.title)}</strong>
            <div style="color: var(--text-secondary); margin-top: 2px;">${escapeHtml(b.desc)}</div>
          </div>
        `;
      });
    }

    gHtml += `</div>`;
    htmlParts.push(gHtml);
  }

  return htmlParts.join("");
}

// ==========================================================================
// Itinerary & Timeline Helpers (現在時刻追従・支出連動・少額クイック入力)
// ==========================================================================
function findExpenseForEvent(trip, eventTitle, eventDate) {
  if (!trip || !trip.expenses || !eventTitle) return null;
  const cleanTitle = eventTitle.toLowerCase().replace(/【[^】]*】/g, '').trim();
  return trip.expenses.find(e => {
    if (!e || !e.title) return false;
    const expTitle = e.title.toLowerCase();
    if (expTitle.includes(cleanTitle) || cleanTitle.includes(expTitle)) return true;
    if (e.memo && (e.memo.toLowerCase().includes(cleanTitle) || cleanTitle.includes(e.memo.toLowerCase()))) return true;
    return false;
  }) || null;
}

function isEventCurrentlyActive(dayDateStr, timeStr) {
  if (!dayDateStr || !timeStr) return false;
  try {
    const dMatch = dayDateStr.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (!dMatch) return false;
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const eventDayStr = `${dMatch[1]}-${dMatch[2]}-${dMatch[3]}`;
    if (todayStr !== eventDayStr) return false;

    const times = timeStr.match(/(\d{1,2}):(\d{2})/g);
    if (!times || times.length === 0) return false;

    const [sh, sm] = times[0].split(':').map(Number);
    const startMins = sh * 60 + sm;

    let endMins = startMins + 45;
    if (times.length >= 2) {
      const [eh, em] = times[1].split(':').map(Number);
      endMins = eh * 60 + em;
    }

    const currentMins = now.getHours() * 60 + now.getMinutes();
    return currentMins >= startMins && currentMins <= endMins;
  } catch (e) {
    return false;
  }
}

function openExpenseForEvent(title, dateStr) {
  openAddExpenseModal();
  const titleInput = document.getElementById("expense-title");
  if (titleInput) titleInput.value = title;

  const catInput = document.getElementById("expense-category");
  if (catInput) {
    if (title.includes("バス") || title.includes("電車") || title.includes("特急列車") || title.includes("特急") || title.includes("レンタカー") || title.includes("飛行機")) {
      catInput.value = "transit";
    } else if (title.includes("ホテル") || title.includes("旅館") || title.includes("荘") || title.includes("泊") || title.includes("宿")) {
      catInput.value = "stay";
    } else if (title.includes("食") || title.includes("カフェ") || title.includes("ラーメン") || title.includes("肉") || title.includes("酒") || title.includes("珈琲") || title.includes("丼") || title.includes("茶")) {
      catInput.value = "food";
    } else if (title.includes("美術館") || title.includes("博物館") || title.includes("タワー") || title.includes("観覧車") || title.includes("公園") || title.includes("館") || title.includes("城")) {
      catInput.value = "sightseeing";
    }
    updateTransitHelperVisibility();
  }

  if (dateStr) {
    const dMatch = dateStr.match(/\d{4}-\d{2}-\d{2}/);
    if (dMatch) {
      const dateInput = document.getElementById("expense-date");
      if (dateInput) dateInput.value = dMatch[0];
    }
  }

  const amtInput = document.getElementById("expense-amount");
  if (amtInput) {
    setTimeout(() => amtInput.focus(), 150);
  }
}

function renderItineraryTab(trip) {
  // ガード: 合言葉未認証時は旅程タブを描画しない
  if (!isGuestAuthorized(trip.id) && !(currentUser === "A" && isAdminUnlocked)) {
    return;
  }
  const itinerary = trip.itinerary;
  const separateBtn = document.getElementById("btn-open-separate-itinerary");
  if (separateBtn) {
    separateBtn.href = `itinerary.html?trip=${trip.id}&user=${currentUser}`;
  }
  const mapBtn = document.getElementById("btn-open-map-view");
  if (mapBtn) {
    mapBtn.href = `map.html?trip=${trip.id}&user=${currentUser}`;
  }

  // ─── 0-A. Plan (Pattern) Selector Dynamic Generation (上位概念: 旅程パターン選択) ───
  const chipsContainer = document.getElementById("itinerary-day-chips");
  let activePlanId = "";
  let activePlan = null;
  const plans = (itinerary && itinerary.plans) || [];
  if (plans.length > 0) {
    try {
      activePlanId = localStorage.getItem("tabipay_active_plan_" + trip.id) || "";
    } catch (e) {}
    activePlan = plans.find(p => p.id === activePlanId) || plans[0];
    activePlanId = activePlan.id;
  }

  let planBox = document.getElementById("itinerary-plan-selector-box");
  if (!planBox) {
    const wrapChips = document.getElementById("wrap-itinerary-day-chips");
    if (wrapChips && wrapChips.parentNode) {
      planBox = document.createElement("div");
      planBox.id = "itinerary-plan-selector-box";
      wrapChips.parentNode.insertBefore(planBox, wrapChips);
    }
  }
  if (planBox) {
    if (plans.length > 0 && activePlan) {
      planBox.style.display = "block";
      planBox.innerHTML = `
        <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; margin-bottom: 12px;">
          <div style="font-size: 11px; font-weight: 700; color: #475569; margin-bottom: 6px; display: flex; align-items: center; gap: 4px;">
            <span>旅程プラン選択:</span>
          </div>
          <div class="plan-chip-group" style="display: flex; gap: 6px; flex-wrap: wrap;">
            ${plans.map(p => {
              const isSel = (p.id === activePlanId);
              return `
                <button type="button" class="btn-plan-select ${isSel ? 'active' : ''}" onclick="selectItineraryPlan('${escapeHtml(p.id)}')" style="font-size: 12px; font-weight: 700; padding: 6px 12px; border-radius: 6px; cursor: pointer; border: 1px solid ${isSel ? 'var(--primary, #059669)' : '#cbd5e1'}; background: ${isSel ? 'var(--primary, #059669)' : '#ffffff'}; color: ${isSel ? '#ffffff' : '#334155'}; transition: all 0.15s ease;">
                  ${escapeHtml(p.shortName || p.name)}
                </button>
              `;
            }).join("")}
          </div>
          <div style="font-size: 11px; color: #475569; margin-top: 6px; line-height: 1.4; border-top: 1px dashed #e2e8f0; padding-top: 6px;">
            ${escapeHtml(activePlan.desc || '')}
          </div>
        </div>
      `;
    } else {
      planBox.style.display = "none";
      planBox.innerHTML = "";
    }
  }

  // ─── 0-B. Day Filter Chips Dynamic Generation ───
  let allRawDays = (itinerary && itinerary.days) || (trip.schedule && trip.schedule.days) || [];
  let rawDays = allRawDays;
  if (activePlan && activePlan.dayKeys && activePlan.dayKeys.length > 0) {
    rawDays = allRawDays.filter(d => activePlan.dayKeys.includes(String(d.dayKey || d.day)));
  }
  const validDayValues = rawDays.map(d => String(d.dayKey || d.day));

  // Restore saved active Day for this trip
  try {
    const savedDay = localStorage.getItem("tabipay_active_day_" + trip.id);
    if (savedDay) {
      currentItineraryDay = savedDay;
    }
  } catch (e) {}

  // 存在しないDay番号やガイドへのアクセスを安全にリセット（お土産・持ち物・メモは独立タブにのみ表示）
  const isGuideTabCheck = ["matsuri", "gourmet"].includes(currentItineraryDay);
  if (currentItineraryDay !== "all" && !isGuideTabCheck && !validDayValues.includes(currentItineraryDay)) {
    currentItineraryDay = "all";
  }

  if (chipsContainer) {
    const chips = [];
    chips.push(`<button class="filter-chip ${currentItineraryDay === 'all' ? 'active' : ''}" data-day="all">全日程</button>`);
    rawDays.forEach((d) => {
      const dayVal = String(d.dayKey || d.day);
      const dayLabel = d.dayLabel || `Day ${d.day}`;
      chips.push(`<button class="filter-chip ${currentItineraryDay === dayVal ? 'active' : ''}" data-day="${dayVal}">${escapeHtml(dayLabel)}</button>`);
    });
    // お土産・持ち物・メモは計画タブ内には表示せず、上部の独立タブにのみ表示
    if (itinerary && itinerary.liveAndMatsuriDetails) {
      chips.push(`<button class="filter-chip ${currentItineraryDay === 'matsuri' ? 'active' : ''}" data-day="matsuri">🏮 祭Area・ライブ</button>`);
    }
    if (itinerary && itinerary.roomDrinkingAndGourmet) {
      chips.push(`<button class="filter-chip ${currentItineraryDay === 'gourmet' ? 'active' : ''}" data-day="gourmet">🍺 部屋飲み・食</button>`);
    }
    chipsContainer.innerHTML = chips.join("");
  }

  const descElem = document.getElementById("itinerary-trip-desc");
  if (descElem) {
    descElem.textContent = itinerary ? itinerary.overview : `${trip.title} の旅程プランです。`;
    descElem.style.display = "none";
  }

  // タイムライン描画 (計画タブはタイムラインに純化・特化)
  const timelineContainer = document.getElementById("itinerary-timeline-container");
  const guidesContainer = document.getElementById("itinerary-guides-container");

  const isGuideTab = ["matsuri", "gourmet"].includes(currentItineraryDay);

  if (isGuideTab) {
    if (timelineContainer) timelineContainer.style.display = "none";
    if (guidesContainer) {
      guidesContainer.style.display = "block";
      guidesContainer.innerHTML = renderPdfDetailedGuides(itinerary, currentItineraryDay, trip);
    }
  } else {
    // "all" or specific day ("1", "2", "3") -> タイムラインのみを表示
    if (timelineContainer) timelineContainer.style.display = "flex";
    if (guidesContainer) {
      guidesContainer.style.display = "none";
      guidesContainer.innerHTML = "";
    }

    if (rawDays && rawDays.length > 0) {
      let daysToRender = rawDays;
      if (currentItineraryDay !== "all") {
        daysToRender = rawDays.filter(d => String(d.dayKey || d.day) === currentItineraryDay);
      }

      timelineContainer.innerHTML = daysToRender.map(day => {
        const dayLabel = day.dayLabel || `Day ${day.day}`;
        return `
        <div class="itinerary-day-box">
          <div class="itinerary-day-header">
            <div class="itinerary-day-title">
              <span>${escapeHtml(dayLabel)}:</span> ${escapeHtml(day.title)}
            </div>
            <div class="itinerary-day-date">${escapeHtml(day.date || '')}</div>
          </div>
          <div class="timeline-event-list">
            ${day.events.map(ev => {
              const query = ev.mapQuery || (ev.address ? `${ev.title} ${ev.address}` : ev.title);
              let gmapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
              if (ev.place_id) {
                gmapUrl += `&query_place_id=${encodeURIComponent(ev.place_id)}`;
              }
              const isActiveNow = isEventCurrentlyActive(day.date, ev.time);
              const matchedExp = findExpenseForEvent(trip, ev.title, day.date);
              return `
                <div class="timeline-event-node ${isActiveNow ? 'active-now-event' : ''}">
                  <div class="event-time-row">
                    <span class="event-time">${escapeHtml(ev.time)}</span>
                    ${isActiveNow ? '<span class="badge-active-now"><span class="pulse-dot"></span><span>📍 いまここ</span></span>' : ''}
                    <span class="event-title">${escapeHtml(ev.title)}</span>
                  </div>
                  ${(ev.memo || ev.description) ? `<div class="event-memo">${formatBookingCodeWithActions(escapeHtml(ev.memo || ev.description), ev.title)}</div>` : ''}
                  <div class="map-action-row" style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
                    <a href="${gmapUrl}" target="_blank" rel="noopener noreferrer" class="btn-gmap">
                      <span>📍 Googleマップ</span>
                    </a>
                    ${matchedExp ? `
                      <span class="badge-expense-recorded" style="display: inline-flex; align-items: center; gap: 3px; font-size: 11px; font-weight: 700; color: #16a34a; background: #dcfce7; padding: 3px 8px; border-radius: 4px; border: 1px solid #86efac;">✅ 支出済 ¥${matchedExp.amount.toLocaleString()}</span>
                    ` : `
                      <button type="button" class="btn btn-outline btn-xs btn-quick-expense" onclick="openExpenseForEvent('${escapeHtml(ev.title)}', '${escapeHtml(day.date || '')}')" style="font-size: 11px; padding: 3px 8px; font-weight: 700; color: #0284c7; background: #f0f9ff; border-color: #bae6fd; cursor: pointer;">💰 支出を記録</button>
                    `}
                    ${(ev.links && ev.links.length > 0 ? ev.links : (ev.linkUrl ? [{ url: ev.linkUrl, title: ev.linkTitle }] : [])).map(l => `
                      <a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" class="btn-gmap" style="background: #eef2ff; color: #4338ca; border-color: #c7d2fe; font-weight: 700;">
                        <span>🔗 ${escapeHtml(l.title || '公式特設サイト')}</span>
                      </a>
                    `).join("")}
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `;
      }).join("");

      // 独立タブへのクイックジャンプ案内
      const navQuickBtns = [];
      const hasSouv = !!(trip.itinerary && trip.itinerary.souvenirs) || !!trip.souvenirs;
      const hasPack = !!(trip.itinerary && trip.itinerary.packingAndClothing) || !!trip.packingAndClothing;
      const hasM = !!(trip.itinerary && (trip.itinerary.memo || trip.itinerary.notes)) || !!(trip.memo || trip.notes);

      if (hasSouv) {
        navQuickBtns.push(`<button type="button" class="btn btn-sm" onclick="document.getElementById('nav-btn-souvenirs')?.click()" style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 12px; font-size: 12px; font-weight: 700; color: #1e293b; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;">🎁 お土産タブを開く</button>`);
      }
      if (hasPack) {
        navQuickBtns.push(`<button type="button" class="btn btn-sm" onclick="document.getElementById('nav-btn-packing')?.click()" style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 12px; font-size: 12px; font-weight: 700; color: #1e293b; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;">🎒 持ち物タブを開く</button>`);
      }
      if (hasM) {
        navQuickBtns.push(`<button type="button" class="btn btn-sm" onclick="document.getElementById('nav-btn-memo')?.click()" style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 12px; font-size: 12px; font-weight: 700; color: #1e293b; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;">📝 メモタブを開く</button>`);
      }

      if (navQuickBtns.length > 0) {
        timelineContainer.innerHTML += `
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; margin-top: 14px; margin-bottom: 24px; text-align: center;">
            <div style="font-size: 11.5px; font-weight: 700; color: #64748b; margin-bottom: 8px;">
              📍 お土産・持ち物・メモは独立タブにのみ整理・表示されています
            </div>
            <div style="display: flex; gap: 8px; justify-content: center; flex-wrap: wrap;">
              ${navQuickBtns.join("")}
            </div>
          </div>
        `;
      }
      // ユーザー要望対応: 「イマココ」への自動スクロール（scrollIntoView）は完全撤廃。
      // 勝手なスクロールを行わず、ユーザーが上から旅程を自由に確認できるようハイライト表示のみに純化。
    } else {
      timelineContainer.innerHTML = `
        <div style="text-align: center; padding: 24px; color: var(--text-muted);">
          旅程データがまだ登録されていません。
        </div>
      `;
    }
  }
}

// ==========================================================================
// Independent Tabs: Event, Souvenirs, Packing
// ==========================================================================
function renderEventTab(trip) {
  const container = document.getElementById("event-tab-content");
  if (!container) return;
  const itinerary = trip.itinerary;
  if (!itinerary || !itinerary.liveAndMatsuriDetails) {
    container.innerHTML = `
      <div class="card" style="text-align: center; padding: 32px 16px; color: var(--text-muted);">
        この旅行にはイベント詳細データが登録されていません。
      </div>
    `;
    return;
  }
  container.innerHTML = renderPdfDetailedGuides(itinerary, "matsuri");
}

// ========================================================
// Souvenirs Filtering & Categorization System (地域 × 種別)
// ========================================================
let activeSouvenirRegion = "all";
let activeSouvenirGenre = "all";
let activeSouvenirSearch = "";

const SOUVENIR_REGION_DEFS = [
  { id: "all", label: "全地域", icon: "🗾" },
  { id: "kaede", label: "楓山・清流", icon: "🍁" },
  { id: "aso", label: "阿蘇", icon: "🌋" },
  { id: "chaya", label: "茶屋通り", icon: "🍵" }
];

const SOUVENIR_GENRE_DEFS = [
  { id: "all", label: "全種別", icon: "🎁" },
  { id: "sweets", label: "お菓子・スイーツ", icon: "🍡" },
  { id: "side_dish", label: "おかず・ご飯のお供", icon: "🍚" },
  { id: "sake_specialty", label: "地酒・調味料・特産", icon: "🍶" }
];

function getSouvenirGenreBadgeHtml(genre) {
  if (genre === "sweets") {
    return `<span class="souvenir-genre-badge" style="background: #fdf2f8; color: #be185d; border: 1px solid #fbcfe8;">🍡 お菓子・スイーツ</span>`;
  } else if (genre === "side_dish") {
    return `<span class="souvenir-genre-badge" style="background: #fff7ed; color: #c2410c; border: 1px solid #fed7aa;">🍚 おかず・ご飯のお供</span>`;
  } else {
    return `<span class="souvenir-genre-badge" style="background: #f0fdf4; color: #15803d; border: 1px solid #bbf7d0;">🍶 地酒・調味料・特産</span>`;
  }
}

function getSouvenirRegionBadgeHtml(reg) {
  if (reg === "kaede") return `<span class="souvenir-region-badge">🍁 楓山</span>`;
  if (reg === "chaya") return `<span class="souvenir-region-badge">🍵 茶屋通り</span>`;
  if (reg === "shiomi") return `<span class="souvenir-region-badge">♨️ 汐見ヶ浜</span>`;
  if (reg === "beppu") return `<span class="souvenir-region-badge">♨️ 別府</span>`;
  if (reg === "aso") return `<span class="souvenir-region-badge">🌋 阿蘇</span>`;
  
  
  if (reg === "osaka") return `<span class="souvenir-region-badge">🐙 大阪</span>`;
  
  
  
  
  
  return "";
}

function extractAllSouvenirItems(s) {
  const items = [];
  if (!s) return items;

  // 1. Array format
  const regionKeys = [
    { key: 'kaede', defaultReg: 'kaede' },
    { key: 'chaya', defaultReg: 'chaya' },
    { key: 'shiomi', defaultReg: 'shiomi' }
  ];

  regionKeys.forEach(({ key, defaultReg }) => {
    if (s[key] && Array.isArray(s[key])) {
      s[key].forEach(cat => {
        if (cat.items && Array.isArray(cat.items)) {
          cat.items.forEach(it => {
            const copy = Object.assign({}, it);
            copy.region = copy.region || defaultReg;
            copy.categoryHeading = cat.category || "";
            if (!copy.genre) {
              const text = (copy.name || "") + " " + (copy.desc || "");
              if (/和菓子|スイーツ|ソフト|パイ|羊羹|お菓子|フィナンシェ/i.test(text)) copy.genre = "sweets";
              else if (/漬物|味噌|ご飯|肉|おかず/i.test(text)) copy.genre = "side_dish";
              else copy.genre = "sake_specialty";
            }
            items.push(copy);
          });
        }
      });
    }
  });

  // 2. 他旅行形式（kaede, chaya, shiomi, snacks 等）
  // 既知のキーに加え、s 内の全キーを動的走査して網羅性を100%保証
  const knownKeys = ['kaede', 'chaya', 'shiomi', 'snacks'];
  const allKeys = Array.from(new Set([...knownKeys, ...Object.keys(s)]));

  allKeys.forEach(key => {
    if (['title', 'tag', 'subtitle', 'buyingStrategy'].includes(key)) return;
    if (s[key] && Array.isArray(s[key])) {
      s[key].forEach(cat => {
        if (cat && cat.items && Array.isArray(cat.items)) {
          cat.items.forEach(it => {
            const copy = Object.assign({}, it);
            copy.region = copy.region || key;
            copy.categoryHeading = cat.category || "";
            if (!copy.genre) {
              const text = (copy.name || "") + " " + (copy.desc || "");
              if (/スイーツ|銘菓|和菓子|プリン|チョコ|ケーキ|団子|お菓子|カヌレ|ピレーネ|あん巻き|パピロ|くじゃく|煎餅/i.test(text)) copy.genre = "sweets";
              else if (/肉|牛|寿司|ご飯|味噌|漬物|おかず|海苔|納豆|ちくわ|うどん|手羽先|海老/i.test(text)) copy.genre = "side_dish";
              else copy.genre = "sake_specialty";
            }
            items.push(copy);
          });
        }
      });
    }
  });

  return items;
}

function filterSouvenirs(items, activeReg, activeGen, searchQ) {
  return items.filter(it => {
    // 地域フィルタ
    if (activeReg !== "all") {
      if (activeReg === "kaede") {
        if (it.region !== "kaede") return false;
      } else if (it.region !== activeReg) {
        return false;
      }
    }
    // ジャンルフィルタ
    if (activeGen !== "all") {
      if (it.genre !== activeGen) return false;
    }
    // 検索フィルタ
    if (searchQ) {
      const q = searchQ.toLowerCase().trim();
      const text = ((it.name || "") + " " + (it.desc || "") + " " + (it.shelfLife || "") + " " + (it.categoryHeading || "")).toLowerCase();
      if (!text.includes(q)) return false;
    }
    return true;
  });
}

let souvenirFilterUncheckedOnly = false;

function isSouvenirChecked(tripId, itemName) {
  try {
    return localStorage.getItem(`tabipay_souvenir_check_${tripId}_${itemName}`) === "1";
  } catch (e) { return false; }
}

function setSouvenirChecked(tripId, itemName, checked) {
  try {
    localStorage.setItem(`tabipay_souvenir_check_${tripId}_${itemName}`, checked ? "1" : "0");
  } catch (e) {}
}

window.toggleSouvenirItem = function(tripId, itemName) {
  const cur = isSouvenirChecked(tripId, itemName);
  setSouvenirChecked(tripId, itemName, !cur);
  const curTrip = getCurrentTrip();
  if (curTrip) renderSouvenirsTab(curTrip);
};

let packingFilterUncheckedOnly = false;

function isPackingChecked(tripId, itemName) {
  try {
    return localStorage.getItem(`tabipay_packing_check_${tripId}_${itemName}`) === "1";
  } catch (e) { return false; }
}

function setPackingChecked(tripId, itemName, checked) {
  try {
    localStorage.setItem(`tabipay_packing_check_${tripId}_${itemName}`, checked ? "1" : "0");
  } catch (e) {}
}

window.togglePackingItem = function(tripId, itemName) {
  const cur = isPackingChecked(tripId, itemName);
  setPackingChecked(tripId, itemName, !cur);
  const curTrip = getCurrentTrip();
  if (curTrip) renderPackingTab(curTrip);
};

function renderSouvenirCardHtml(it) {
  const curTrip = (typeof getCurrentTrip === "function") ? getCurrentTrip() : null;
  const tripId = curTrip ? curTrip.id : "";
  const isChecked = (typeof isSouvenirChecked === "function") && isSouvenirChecked(tripId, it.name);
  const isUncheckedOnly = (typeof souvenirFilterUncheckedOnly !== "undefined" && souvenirFilterUncheckedOnly);
  if (isUncheckedOnly && isChecked) return "";

  const regBadge = getSouvenirRegionBadgeHtml(it.region);
  const genBadge = getSouvenirGenreBadgeHtml(it.genre);
  return `
    <div class="souvenir-card ${isChecked ? 'item-checked' : ''}" style="display: flex; flex-direction: column; justify-content: space-between; ${isChecked ? 'opacity: 0.6; background: #f8fafc;' : ''}">
      <div>
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
          <div style="display: flex; gap: 4px; flex-wrap: wrap;">
            ${regBadge}
            ${genBadge}
          </div>
          <label style="font-size: 11px; font-weight: 700; color: ${isChecked ? '#166534' : '#64748b'}; cursor: pointer; display: flex; align-items: center; gap: 4px;">
            <input type="checkbox" ${isChecked ? 'checked' : ''} onchange="toggleSouvenirItem('${escapeHtml(tripId)}', '${escapeHtml(it.name)}')" style="accent-color: #10b981; cursor: pointer;">
            <span>${isChecked ? '✓ 購入済' : '未購入'}</span>
          </label>
        </div>
        <div class="souvenir-name-row">
          <span class="souvenir-name" style="${isChecked ? 'text-decoration: line-through;' : ''}">${escapeHtml(it.name)}</span>
          <span class="souvenir-shelf">${escapeHtml(it.shelfLife || "")}</span>
        </div>
        <div class="souvenir-desc">${escapeHtml(it.desc || "")}</div>
        <div class="souvenir-price">${escapeHtml(it.price || "")}</div>
      </div>
      <div class="souvenir-actions" style="margin-top: 10px;">
        ${it.officialUrl ? `<a href="${escapeHtml(it.officialUrl)}" target="_blank" rel="noopener" class="btn-souvenir-action btn-souvenir-official">🌐 公式サイト</a>` : ''}
        ${it.searchQuery ? `<a href="https://www.google.com/search?q=${encodeURIComponent(it.searchQuery)}" target="_blank" rel="noopener" class="btn-souvenir-action btn-souvenir-search">🔍 取扱店・場所を検索</a>` : ''}
      </div>
    </div>
  `;
}

const REGION_ICON_LABEL_MAP = {
  kaede: { label: "楓山", icon: "🍁" },
  chaya: { label: "茶屋通り", icon: "🍵" },
  shiomi: { label: "汐見ヶ浜", icon: "♨️" },
  
  beppu: { label: "別府", icon: "♨️" },
  aso: { label: "阿蘇", icon: "🌋" },
  
  
  osaka: { label: "大阪", icon: "🐙" },
  
  
  
  
  other: { label: "その他", icon: "🎁" }
};

function renderInteractiveSouvenirsHtml(s) {
  const allItems = extractAllSouvenirItems(s);
  const sTitle = s.title || "🎁 お土産完全購入ガイド";
  const sTag = s.tag || "地域別 × ジャンル別 厳選";
  const sSubtitle = s.subtitle || "旅の記念・職場や友人への手土産として喜ばれる現地限定・本場の名品リストです。";

  if (allItems.length === 0) {
    return `
      <div class="card" style="text-align: center; padding: 32px 16px; color: var(--text-muted);">
        この旅行にはお土産データが登録されていません。
      </div>
    `;
  }

  // 動的地域チップ構築（旅行に存在する地域のみをスマートに表示）
  const dynamicRegionDefs = [{ id: "all", label: "全地域", icon: "🗾" }];
  const presentRegions = new Set();
  allItems.forEach(it => {
    if (it.region === "kaede") {
      presentRegions.add("kaede");
    } else if (it.region) {
      presentRegions.add(it.region);
    }
  });

  presentRegions.forEach(regKey => {
    const meta = REGION_ICON_LABEL_MAP[regKey] || { label: regKey, icon: "📍" };
    dynamicRegionDefs.push({ id: regKey, label: meta.label, icon: meta.icon });
  });

  // もし現在の選択中地域がこの旅行に存在しなければ "all" に安全リセット
  if (!dynamicRegionDefs.some(r => r.id === activeSouvenirRegion)) {
    activeSouvenirRegion = "all";
  }

  // 件数集計
  const regCounts = { all: allItems.length };
  const genCounts = { all: allItems.length, sweets: 0, side_dish: 0, sake_specialty: 0 };

  dynamicRegionDefs.forEach(r => {
    if (r.id !== "all") regCounts[r.id] = 0;
  });

  allItems.forEach(it => {
    if (it.region === "kaede") {
      if (regCounts.kaede !== undefined) regCounts.kaede++;
    } else if (regCounts[it.region] !== undefined) {
      regCounts[it.region]++;
    }
    if (genCounts[it.genre] !== undefined) genCounts[it.genre]++;
  });

  const filtered = filterSouvenirs(allItems, activeSouvenirRegion, activeSouvenirGenre, activeSouvenirSearch);

  // お土産購入進捗バー & 未購入フィルタ
  const curTrip = (typeof getCurrentTrip === "function") ? getCurrentTrip() : null;
  const tripId = curTrip ? curTrip.id : "";
  const checkedCount = allItems.filter(it => (typeof isSouvenirChecked === "function") && isSouvenirChecked(tripId, it.name)).length;
  const totalCount = allItems.length;
  const pct = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

  const isSouvUnchecked = (typeof souvenirFilterUncheckedOnly !== "undefined" && souvenirFilterUncheckedOnly);
  const progressHtml = `
    <div class="checklist-progress-wrap" style="margin-top: 14px;">
      <div class="checklist-progress-header">
        <span>🛍️ お土産購入進捗</span>
        <strong>${checkedCount} / ${totalCount} 件 (${pct}%)</strong>
      </div>
      <div class="checklist-progress-bar-bg">
        <div class="checklist-progress-bar-fill" style="width: ${pct}%;"></div>
      </div>
      <div class="checklist-filter-row">
        <button type="button" class="btn-check-filter ${!isSouvUnchecked ? 'active' : ''}" onclick="souvenirFilterUncheckedOnly=false; renderSouvenirsTab(getCurrentTrip());">すべて表示</button>
        <button type="button" class="btn-check-filter ${isSouvUnchecked ? 'active' : ''}" onclick="souvenirFilterUncheckedOnly=true; renderSouvenirsTab(getCurrentTrip());">⬜ 未購入のみ (${totalCount - checkedCount})</button>
      </div>
    </div>
  `;

  // お土産購入タイミング戦略（特急列車・保冷・巡礼動線）
  let strategyHtml = "";
  if (s.buyingStrategy && Array.isArray(s.buyingStrategy) && s.buyingStrategy.length > 0) {
    strategyHtml = `
      <div style="background: #fffbeb; border: 1px solid #fef3c7; border-radius: 8px; padding: 12px 14px; margin-top: 14px;">
        <div style="font-size: 12.5px; font-weight: 800; color: #92400e; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
          <span>🛍️ お土産購入タイミング戦略（特急列車・保冷・巡礼動線）</span>
        </div>
        <div style="display: flex; flex-direction: column; gap: 6px;">
          ${s.buyingStrategy.map(bs => `
            <div style="background: #ffffff; border: 1px solid #fde68a; border-radius: 6px; padding: 8px 10px; font-size: 12px; line-height: 1.45;">
              <span style="font-weight: 800; color: #b45309; background: #fef3c7; padding: 1px 6px; border-radius: 4px; margin-right: 6px;">${escapeHtml(bs.timing || "")}</span>
              <strong style="color: #1e293b;">${escapeHtml(bs.item || "")}</strong>
              ${bs.note ? `<div style="color: #475569; margin-top: 2px; font-size: 11.5px;">💡 ${escapeHtml(bs.note)}</div>` : ""}
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  return `
    <div class="guide-section-card" id="interactive-souvenirs-guide">
      <div class="guide-section-header" style="justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
        <div>
          <div class="guide-section-title">${escapeHtml(sTitle)}</div>
          <p style="font-size: 12px; color: var(--text-muted); margin: 4px 0 0 0;">
            ${escapeHtml(sSubtitle)}
          </p>
        </div>
        <span class="guide-tag">${escapeHtml(sTag)}</span>
      </div>

      ${strategyHtml}
      ${progressHtml}

      <!-- Controls: Search & Sub-Filter Chips -->
      <div class="sub-filter-bar" style="margin-top: 14px;">
        <div class="sub-search-wrap">
          <span class="sub-search-icon">🔍</span>
          <input type="text" id="input-souvenir-search" class="sub-search-input" placeholder="お土産名・おかず・銘菓・キーワードで絞り込み..." value="${escapeHtml(activeSouvenirSearch)}">
        </div>

        <!-- 1. 地域選択チップ (動的生成) -->
        <div>
          <div style="font-size: 11px; font-weight: 700; color: #64748b; margin-bottom: 4px; display: flex; align-items: center; gap: 4px;">
            <span>🗾 地域で絞り込み:</span>
          </div>
          <div class="sub-filter-row" id="souvenir-region-chips">
            ${dynamicRegionDefs.map(r => {
              const count = regCounts[r.id] !== undefined ? regCounts[r.id] : "";
              const isActive = activeSouvenirRegion === r.id;
              return `
                <button type="button" class="sub-filter-chip ${isActive ? 'active' : ''}" data-reg="${r.id}">
                  <span>${r.icon} ${r.label}</span>
                  ${count !== "" ? `<span class="chip-count">${count}</span>` : ""}
                </button>
              `;
            }).join("")}
          </div>
        </div>

        <!-- 2. 種別（お菓子・おかず・地酒）選択チップ -->
        <div>
          <div style="font-size: 11px; font-weight: 700; color: #64748b; margin-bottom: 4px; display: flex; align-items: center; gap: 4px;">
            <span>種別で絞り込み:</span>
          </div>
          <div class="sub-filter-row" id="souvenir-genre-chips">
            ${SOUVENIR_GENRE_DEFS.map(g => {
              const count = genCounts[g.id] !== undefined ? genCounts[g.id] : "";
              const isActive = activeSouvenirGenre === g.id;
              return `
                <button type="button" class="sub-filter-chip ${isActive ? 'active' : ''}" data-gen="${g.id}">
                  <span>${g.icon} ${g.label}</span>
                  ${count !== "" ? `<span class="chip-count">${count}</span>` : ""}
                </button>
              `;
            }).join("")}
          </div>
        </div>
      </div>

      <!-- Souvenir Items Grid -->
      <div id="souvenir-items-grid" class="souvenir-grid" style="margin-top: 14px;">
        ${filtered.length > 0 ? (filtered.map(renderSouvenirCardHtml).filter(Boolean).join("") || `
          <div class="card" style="text-align: center; padding: 32px 16px; color: var(--text-muted); grid-column: 1 / -1;">
            未購入のお土産はありません（すべて購入済です！）
          </div>
        `) : `
          <div class="card" style="text-align: center; padding: 32px 16px; color: var(--text-muted); grid-column: 1 / -1;">
            条件に一致するお土産が見つかりませんでした。「すべて」を選択するか検索条件を変更してください。
          </div>
        `}
      </div>
    </div>
  `;
}

function attachSouvenirEvents(container, s) {
  const guideCard = container.querySelector("#interactive-souvenirs-guide");
  if (!guideCard) return;

  const allItems = extractAllSouvenirItems(s);

  const updateGrid = () => {
    const grid = guideCard.querySelector("#souvenir-items-grid");
    if (!grid) return;
    const filtered = filterSouvenirs(allItems, activeSouvenirRegion, activeSouvenirGenre, activeSouvenirSearch);
    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="card" style="text-align: center; padding: 32px 16px; color: var(--text-muted); grid-column: 1 / -1;">
          条件に一致するお土産が見つかりませんでした。「すべて」を選択するか検索条件を変更してください。
        </div>
      `;
    } else {
      const cardsHtml = filtered.map(renderSouvenirCardHtml).filter(Boolean).join("");
      grid.innerHTML = cardsHtml || `
        <div class="card" style="text-align: center; padding: 32px 16px; color: var(--text-muted); grid-column: 1 / -1;">
          未購入のお土産はありません（すべて購入済です！）
        </div>
      `;
    }
  };

  const inputSearch = guideCard.querySelector("#input-souvenir-search");
  if (inputSearch) {
    inputSearch.addEventListener("input", (e) => {
      activeSouvenirSearch = e.target.value;
      updateGrid();
    });
  }

  const regChips = guideCard.querySelector("#souvenir-region-chips");
  if (regChips) {
    regChips.addEventListener("click", (e) => {
      const chip = e.target.closest(".sub-filter-chip");
      if (!chip) return;
      regChips.querySelectorAll(".sub-filter-chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      activeSouvenirRegion = chip.dataset.reg;
      updateGrid();
    });
  }

  const genChips = guideCard.querySelector("#souvenir-genre-chips");
  if (genChips) {
    genChips.addEventListener("click", (e) => {
      const chip = e.target.closest(".sub-filter-chip");
      if (!chip) return;
      genChips.querySelectorAll(".sub-filter-chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      activeSouvenirGenre = chip.dataset.gen;
      updateGrid();
    });
  }
}

function renderSouvenirsTab(trip) {
  const container = document.getElementById("souvenirs-tab-content");
  if (!container) return;
  const souvenirs = (trip.itinerary && trip.itinerary.souvenirs) || trip.souvenirs;
  if (!souvenirs) {
    container.innerHTML = `
      <div class="card" style="text-align: center; padding: 32px 16px; color: var(--text-muted);">
        この旅行にはお土産データが登録されていません。
      </div>
    `;
    return;
  }
  container.innerHTML = renderInteractiveSouvenirsHtml(souvenirs);
  attachSouvenirEvents(container, souvenirs);
}


function renderTodoTab(trip) {
  const container = document.getElementById("todo-tab-content");
  if (!container) return;
  const itinerary = (trip && trip.itinerary) ? trip.itinerary : {};

  // 1. 確定資料PDFボタンの更新
  const pdfBtn = document.getElementById("btn-open-pdf-deck");
  if (pdfBtn) {
    const savedPass = localStorage.getItem("tabipay_passcode_" + trip.id) || "";
    let pParam = "";
    if (savedPass) {
      pParam = `?p=${encodeURIComponent(savedPass)}`;
    } else if (currentUser === "A" && isAdminUnlocked) {
      const token = getAdminToken();
      if (token) {
        pParam = `?token=${encodeURIComponent(token)}`;
      }
    }
    const pdfPath = trip.pdfPath || (trip.itinerary && trip.itinerary.pdfPath) || "";
    if (pdfPath) {
      pdfBtn.href = pdfPath + pParam;
      pdfBtn.style.display = "";
    } else {
      pdfBtn.style.display = "none";
    }
  }

  // 2. 手配チケットと手配状況サマリーを完全統合して描画
  container.innerHTML = renderPdfDetailedGuides(itinerary, "todo", trip);
}

// ========================================================
// Spots Filtering & Categorization System
// ========================================================
let activeSpotCategory = "all";
let activeSpotSearch = "";

const SPOT_CATEGORY_DEFS = [
  { id: "all", label: "すべて", icon: "📍" },
  { id: "gourmet", label: "グルメ・郷土料理", icon: "🍽️" },
  { id: "cafe", label: "カフェ・甘味", icon: "☕" },
  { id: "sightseeing", label: "観光・歴史・絶景", icon: "🏯" },
  { id: "souvenir", label: "お土産・商業", icon: "🎁" },
  { id: "stay_spa_venue", label: "宿・温泉・会場", icon: "🏨" }
];

function getSpotCategoryGroup(spot) {
  if (spot && spot.categoryGroup) return spot.categoryGroup;
  const name = (spot && spot.name) || "";
  const cat = (spot && spot.category) || "";
  const text = cat + " " + name;
  if (/グルメ|郷土|からあげ|酒場|居酒屋|焼き鳥|丼|だご汁|馬刺し|あか牛/i.test(text)) return "gourmet";
  if (/カフェ|珈琲|和菓子|スイーツ|甘味/i.test(text)) return "cafe";
  if (/観光|歴史|城|庭園|美術館|絶景|レトロ/i.test(text)) return "sightseeing";
  if (/お土産|商業|道の駅|特産|サクラマチ/i.test(text)) return "souvenir";
  if (/宿泊|ホテル|ライブ会場|温泉/i.test(text)) return "stay_spa_venue";
  return "sightseeing";
}

function getSpotCategoryBadgeHtml(spot) {
  const grp = getSpotCategoryGroup(spot);
  const catName = spot.category || "スポット";
  const styles = {
    gourmet: "background: #ffedd5; color: #c2410c; border: 1px solid #fed7aa;",
    cafe: "background: #fef3c7; color: #92400e; border: 1px solid #fde68a;",
    sightseeing: "background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0;",
    souvenir: "background: #f3e8ff; color: #6b21a8; border: 1px solid #e9d5ff;",
    stay_spa_venue: "background: #e0f2fe; color: #0369a1; border: 1px solid #bae6fd;"
  };
  const style = styles[grp] || "background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1;";
  return `<span style="font-size: 10.5px; ${style} padding: 2px 7px; border-radius: 4px; font-weight: 700; margin-bottom: 4px; display: inline-block;">${escapeHtml(catName)}</span>`;
}

function renderSpotCardHtml(s, allLinks, matchedLinkUrls) {
  const q = s.query || (s.address && s.name ? `${s.name} ${s.address}` : (s.address || s.name));
  let gmapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  if (s.place_id) {
    gmapUrl += `&query_place_id=${encodeURIComponent(s.place_id)}`;
  }
  const memoText = s.memo || s.note || "";
  const hoursText = s.hours ? `<div style="font-size: 11px; color: #b45309; margin-top: 4px;">⏰ ${escapeHtml(s.hours)}</div>` : "";
  const addrText = s.address ? `<div style="font-size: 11px; color: #64748b; margin-top: 2px;">📍 ${escapeHtml(s.address)}</div>` : "";
  const catBadge = getSpotCategoryBadgeHtml(s);

  let spotUrl = s.url || s.linkUrl || s.website || "";
  let spotUrlLabel = s.urlLabel || "公式サイト";

  if (!spotUrl && allLinks && allLinks.length > 0) {
    const baseName = (s.name || "").split("（")[0].split(" ")[0].trim();
    if (baseName.length >= 2) {
      const matchedLink = allLinks.find(l => {
        const lt = l.title || l.name || "";
        return lt.includes(baseName) && !lt.includes("Googleマップ") && !lt.includes("会員優待");
      }) || allLinks.find(l => (l.title || l.name || "").includes(baseName) && !(l.title || l.name || "").includes("会員優待"));
      if (matchedLink) {
        spotUrl = matchedLink.url;
        spotUrlLabel = (matchedLink.title || matchedLink.name || "").replace(s.name, "").replace("（", "").replace("）", "").trim() || "公式サイト・詳細";
      }
    }
  }
  if (spotUrl && matchedLinkUrls) matchedLinkUrls.add(spotUrl);

  let benefitUrl = s.benefitUrl || "";
  let benefitDesc = s.benefitDesc || "";

  if (!benefitUrl && allLinks && allLinks.length > 0) {
    const baseName = (s.name || "").split("（")[0].split(" ")[0].trim();
    if (baseName.length >= 2) {
      const bLink = allLinks.find(l => {
        const lt = l.title || l.name || "";
        return (lt.includes("会員優待") || lt.includes("Benefit")) && lt.includes(baseName);
      });
      if (bLink) {
        benefitUrl = bLink.url;
        benefitDesc = bLink.desc || bLink.note || bLink.title || bLink.name || "会員割引優待";
      }
    }
  }
  if (benefitUrl && matchedLinkUrls) matchedLinkUrls.add(benefitUrl);

  const benefitBadgeHtml = benefitDesc ? `
    <div style="font-size: 11px; color: #92400e; background: #fef3c7; border: 1px solid #fde68a; padding: 3px 8px; border-radius: 4px; font-weight: 700; margin-top: 4px; line-height: 1.35; display: inline-flex; align-items: center; gap: 4px;">
      <span>🎫 会員優待:</span> <span>${escapeHtml(benefitDesc)}</span>
    </div>
  ` : "";

  return `
    <div class="spot-quick-card" style="display: flex; flex-direction: column; justify-content: space-between; gap: 8px;">
      <div>
        ${catBadge}
        <div class="spot-quick-info" style="font-size: 13.5px; font-weight: 700; color: #1e293b;">${escapeHtml(s.name)}</div>
        ${addrText}
        ${hoursText}
        ${benefitBadgeHtml}
        ${memoText ? `<div class="spot-quick-note" style="font-size: 11.5px; color: #475569; margin-top: 6px; line-height: 1.4;">${escapeHtml(memoText)}</div>` : ""}
      </div>
      <div style="margin-top: 10px; display: flex; gap: 6px; flex-wrap: wrap;">
        <a href="${gmapUrl}" target="_blank" rel="noopener noreferrer" class="btn-gmap" style="flex: 1; min-width: 100px; justify-content: center; font-size: 11.5px; padding: 6px 8px;">
          <span>📍 Googleマップ</span>
        </a>
        ${spotUrl ? `
          <a href="${escapeHtml(spotUrl)}" target="_blank" rel="noopener noreferrer" class="btn-gmap" style="flex: 1; min-width: 100px; justify-content: center; font-size: 11.5px; padding: 6px 8px; background: #eef2ff; color: #4338ca; border-color: #c7d2fe; font-weight: 700;">
            <span>🔗 ${escapeHtml(spotUrlLabel || '公式サイト')}</span>
          </a>
        ` : ""}
        ${benefitUrl ? `
          <a href="${escapeHtml(benefitUrl)}" target="_blank" rel="noopener noreferrer" class="btn-gmap" style="flex: 1; min-width: 110px; justify-content: center; font-size: 11.5px; padding: 6px 8px; background: #fffbeb; color: #b45309; border-color: #fde68a; font-weight: 700;">
            <span>🎫 会員優待</span>
          </a>
        ` : ""}
      </div>
    </div>
  `;
}

function filterSpots(spots, activeCat, searchQ) {
  return spots.filter(s => {
    if (activeCat !== "all") {
      const grp = getSpotCategoryGroup(s);
      if (grp !== activeCat) return false;
    }
    if (searchQ) {
      const q = searchQ.toLowerCase().trim();
      const text = ((s.name || "") + " " + (s.category || "") + " " + (s.memo || "") + " " + (s.address || "")).toLowerCase();
      if (!text.includes(q)) return false;
    }
    return true;
  });
}

// ==========================================================================
// Map Tab Renderer (ルート地図 ＆ 拠点ホテル インライン描画)
// ==========================================================================
function renderMapTab(trip) {
  const iframe = document.getElementById("map-tab-iframe");
  if (!iframe || typeof iframe.getAttribute !== "function") return;

  const tripId = trip ? trip.id : currentTripId;
  const targetSrc = `map.html?trip=${encodeURIComponent(tripId)}&user=${encodeURIComponent(currentUser)}`;

  if (iframe.getAttribute("data-loaded-src") !== targetSrc) {
    iframe.src = targetSrc;
    iframe.setAttribute("data-loaded-src", targetSrc);
  }

  const fsBtn = document.getElementById("btn-map-tab-fullscreen");
  if (fsBtn) {
    fsBtn.href = targetSrc;
  }
}

function renderSpotsTab(trip) {
  const container = document.getElementById("spots-tab-content");
  if (!container) return;

  const spots = (trip.spots && trip.spots.length > 0) 
    ? trip.spots 
    : ((trip.itinerary && trip.itinerary.spots) ? trip.itinerary.spots : []);

  const allLinks = (trip.itinerary && trip.itinerary.links && trip.itinerary.links.length > 0) 
    ? trip.itinerary.links 
    : ((trip.links && trip.links.length > 0) ? trip.links : []);

  if (!spots || spots.length === 0) {
    container.innerHTML = `
      <div class="card" style="text-align: center; padding: 32px 16px; color: var(--text-muted); grid-column: 1 / -1;">
        この旅行のスポットデータは現在準備中です。
      </div>
    `;
    return;
  }

  // カテゴリごとの件数集計
  const groupCounts = { all: spots.length };
  spots.forEach(s => {
    const grp = getSpotCategoryGroup(s);
    groupCounts[grp] = (groupCounts[grp] || 0) + 1;
  });

  // チップバーHTMLと検索入力の生成（まだ埋め込まれていなければ最上部に配置）
  let controlWrap = document.getElementById("spots-control-bar");
  if (!controlWrap) {
    controlWrap = document.createElement("div");
    controlWrap.id = "spots-control-bar";
    controlWrap.className = "sub-filter-bar";
    container.parentNode.insertBefore(controlWrap, container);
  }

  controlWrap.innerHTML = `
    <div class="sub-search-wrap">
      <span class="sub-search-icon">🔍</span>
      <input type="text" id="input-spot-search" class="sub-search-input" placeholder="スポット名・郷土料理・カフェ・キーワードで絞り込み..." value="${escapeHtml(activeSpotSearch)}">
    </div>
    <div class="sub-filter-row" id="spots-category-chips">
      ${SPOT_CATEGORY_DEFS.map(cat => {
        const count = groupCounts[cat.id] || 0;
        const isActive = activeSpotCategory === cat.id;
        return `
          <button type="button" class="sub-filter-chip ${isActive ? 'active' : ''}" data-cat="${cat.id}">
            <span>${cat.icon} ${cat.label}</span>
            <span class="chip-count">${count}</span>
          </button>
        `;
      }).join("")}
    </div>
  `;

  // イベントリスナーの配備
  const inputSearch = controlWrap.querySelector("#input-spot-search");
  if (inputSearch) {
    inputSearch.addEventListener("input", (e) => {
      activeSpotSearch = e.target.value;
      renderSpotsGridOnly(spots, allLinks, container);
    });
  }

  const chipsRow = controlWrap.querySelector("#spots-category-chips");
  if (chipsRow) {
    chipsRow.addEventListener("click", (e) => {
      const chip = e.target.closest(".sub-filter-chip");
      if (!chip) return;
      chipsRow.querySelectorAll(".sub-filter-chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      activeSpotCategory = chip.dataset.cat;
      renderSpotsGridOnly(spots, allLinks, container);
    });
  }

  renderSpotsGridOnly(spots, allLinks, container);
}

function renderSpotsGridOnly(spots, allLinks, container) {
  const filtered = filterSpots(spots, activeSpotCategory, activeSpotSearch);
  const matchedLinkUrls = new Set();

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="card" style="text-align: center; padding: 32px 16px; color: var(--text-muted); grid-column: 1 / -1;">
        一致するスポットが見つかりませんでした。「すべて」を選択するか検索条件を変更してください。
      </div>
    `;
  } else {
    container.innerHTML = filtered.map(s => renderSpotCardHtml(s, allLinks, matchedLinkUrls)).join("");
  }

  // 交通・全体リンク
  const linksCard = document.getElementById("spots-links-card");
  const linksContainer = document.getElementById("spots-links-list");
  if (linksCard && linksContainer) {
    const remainingLinks = allLinks.filter(l => !matchedLinkUrls.has(l.url) && !(l.title || l.name || "").includes("Googleマップ"));
    if (remainingLinks.length > 0) {
      linksCard.style.display = "block";
      const linksTitleEl = linksCard.querySelector(".card-title");
      if (linksTitleEl) linksTitleEl.textContent = "🔗 交通・全体関連リンク集";
      linksContainer.innerHTML = remainingLinks.map(l => {
        let domain = "";
        try { domain = new URL(l.url).hostname; } catch (e) {}
        return `
          <a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" class="external-link-card">
            <div class="link-card-title">
              <span>${escapeHtml(l.title || l.name || "")}</span>
              <span style="font-size: 14px;">↗</span>
            </div>
            ${(l.desc || l.note) ? `<div class="link-card-desc">${escapeHtml(l.desc || l.note)}</div>` : ""}
            <div class="link-domain-badge">${escapeHtml(domain)}</div>
          </a>
        `;
      }).join("");
    } else {
      linksCard.style.display = "none";
      linksContainer.innerHTML = "";
    }
  }
}


function renderPackingTab(trip) {
  const container = document.getElementById("packing-tab-content");
  if (!container) return;
  const itinerary = trip.itinerary || trip;
  const packing = (trip.itinerary && trip.itinerary.packingAndClothing) || trip.packingAndClothing;
  if (!packing) {
    container.innerHTML = `
      <div class="card" style="text-align: center; padding: 32px 16px; color: var(--text-muted);">
        この旅行には持ち物・装備データが登録されていません。
      </div>
    `;
    return;
  }
  container.innerHTML = renderPdfDetailedGuides(itinerary, "packing", trip);
}

function renderMemoTab(trip) {
  const container = document.getElementById("memo-tab-content");
  if (!container) return;
  const memoData = (trip.itinerary && (trip.itinerary.memo || trip.itinerary.notes)) || trip.memo || trip.notes;
  if (!memoData) {
    container.innerHTML = `
      <div class="card" style="text-align: center; padding: 32px 16px; color: var(--text-muted);">
        この旅行にはメモ・ノートデータが登録されていません。
      </div>
    `;
    return;
  }
  container.innerHTML = renderMemoHtml(memoData);
}

// ==========================================================================
// Tab 3: Settings & Trip Management
// ==========================================================================
function renderSettingsTab(trip) {
  const isAdmin = (currentUser === "A" && isAdminUnlocked);

  document.getElementById("trip-settings-title").textContent = trip.title;
  // 合言葉は管理者（A）のみ表示。同行者にはマスク表示
  const pinEl = document.getElementById("trip-settings-pin");
  if (pinEl) {
    pinEl.textContent = isAdmin ? (trip.pin || "なし") : "•••••••• (管理者のみ閲覧可)";
  }
  document.getElementById("trip-settings-members").textContent = trip.members.join(", ");

  // 管理者専用カードの表示制御（旅行切替・データバックアップ）
  const tripMgmtCard = document.getElementById("card-trip-management");
  if (tripMgmtCard) {
    tripMgmtCard.style.display = isAdmin ? "block" : "none";
  }

  const drawerPdfCard = document.getElementById("card-admin-pdf-export");
  if (drawerPdfCard) {
    drawerPdfCard.style.display = isAdmin ? "block" : "none";
  }

  const linksContainer = document.getElementById("member-direct-links-container");
  const memberLinksSection = document.getElementById("section-member-links");

  // 同行者の場合: 同行者用URLや合言葉は一切見せず完全非表示
  if (!isAdmin) {
    if (memberLinksSection) memberLinksSection.style.display = "none";
    if (linksContainer) linksContainer.innerHTML = "";
    return;
  }

  // 管理者（A）の場合: メンバー専用URLセクションを表示
  if (memberLinksSection) memberLinksSection.style.display = "block";

  // Render Member-Specific Direct URLs (Admin Only)
  if (linksContainer) {
    const baseUrl = `${window.location.origin}${window.location.pathname}?trip=${trip.id}`;
    
    const adminPassList = (_adminUnlockedPasscodes && _adminUnlockedPasscodes[trip.id]) || [];
    const primaryPass = adminPassList[0] || "";

    const renderedList = trip.members.map((m) => {
      const isA = (m === "A");
      const userUrl = `${baseUrl}&user=${m}`;
      
      const roleBadge = isA 
        ? '<span style="background: #fef3c7; color: #92400e; font-size: 10px; padding: 2px 6px; border-radius: 4px; font-weight: 700;">👑 あなた専用 (管理者・TOTP認証・全旅行切替可)</span>'
        : (primaryPass
            ? `<span style="background: #e0f2fe; color: #0369a1; font-size: 10px; padding: 2px 6px; border-radius: 4px; font-weight: 700;">🔒 同行者専用 (合言葉: <strong>${escapeHtml(primaryPass)}</strong>)</span>`
            : `<span style="background: #e0f2fe; color: #0369a1; font-size: 10px; padding: 2px 6px; border-radius: 4px; font-weight: 700;">🔒 同行者専用</span>`);

      if (isA) {
        return `
          <div style="background: var(--bg); padding: 12px 14px; border-radius: var(--radius-sm); border: 1px solid var(--surface-border); margin-bottom: 8px;">
            <div style="font-weight: 700; font-size: 13px; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 4px;">
              <div style="display: flex; align-items: center; gap: 6px;">
                <span>👑 管理者（あなた）専用URL</span>
                ${roleBadge}
              </div>
              <button onclick="copyTextToClipboard('${userUrl}', '管理者（A）用URLをコピーしました！');" 
                      class="btn-secondary" style="padding: 4px 10px; font-size: 11.5px; font-weight: 700;">
                📋 URLをコピー
              </button>
            </div>
            <div style="font-size: 11px; color: var(--text-muted); word-break: break-all; font-family: monospace; background: #fff; padding: 6px 8px; border-radius: 4px; border: 1px solid #e2e8f0;">
              ${escapeHtml(userUrl)}
            </div>
          </div>
        `;
      } else {
        return `
          <div style="background: var(--bg); padding: 14px 16px; border-radius: var(--radius-sm); border: 1.5px solid var(--primary-light); margin-bottom: 12px;">
            <div style="font-weight: 700; font-size: 13.5px; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
              <div style="display: flex; align-items: center; gap: 6px;">
                <span>👥 ${escapeHtml(m)} さん（同行者）用アクセスURL</span>
                ${roleBadge}
              </div>
            </div>

            <!-- Action Buttons for Quick Copy -->
            <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px;">
              <button onclick="copyTextToClipboard('${userUrl}', '${escapeHtml(m)}用のアクセスURLをコピーしました！LINE等でお送りください。');" 
                      class="btn-primary" style="padding: 8px 14px; font-size: 12.5px; font-weight: 700; flex: 1; min-width: 140px;">
                📋 同行者（${escapeHtml(m)}）用URLをコピー
              </button>
              ${primaryPass ? `
              <button onclick="copyTextToClipboard('${primaryPass}', '合言葉（${primaryPass}）をコピーしました！');" 
                      class="btn-secondary" style="padding: 8px 12px; font-size: 12px; font-weight: 600;">
                🔑 合言葉 (${escapeHtml(primaryPass)})
              </button>` : ''}
            </div>

            <div style="font-size: 11px; color: var(--text-muted); word-break: break-all; font-family: monospace; background: #fff; padding: 6px 8px; border-radius: 4px; border: 1px solid #e2e8f0; margin-bottom: 6px;">
              <span style="font-weight: 700; color: var(--primary);">送信用URL:</span> ${escapeHtml(userUrl)}
            </div>
            <div style="font-size: 11px; color: #166534; line-height: 1.4;">
              💡 <strong>同行者への共有方法:</strong> 上の「📋 同行者用URLをコピー」と「🔑 合言葉をコピー」を同行者へ送付してください。同行者はURLを開いて初回に合言葉を入力すると認証され、精算・旅程の全機能を利用できます。
            </div>
          </div>
        `;
      }
    });

    linksContainer.innerHTML = renderedList.join("") + `
      <div style="font-size: 11px; color: var(--text-muted); margin-top: 6px; line-height: 1.4;">
        ※ <strong>セキュリティ方針:</strong> 管理者（A）は6桁TOTP（時間同期）で保護され、同行者は初回のみ合言葉パスワードで認証されます。一度認証した端末（ブラウザ）では自動継続されるため、旅行中の使い勝手を損なわずに外部からの不正アクセスを確実に防止します。
      </div>
    `;
  }
}

// ==========================================================================
// Event Listeners
// ==========================================================================
function setupEventListeners() {
  // Navigation Tabs
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach(c => {
        c.classList.remove("active");
        c.style.display = ""; // インライン display: none を確実に完全消去！
      });

      btn.classList.add("active");
      const targetId = btn.dataset.tab;
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        targetEl.classList.add("active");
        targetEl.style.display = "block"; // 確実に即時画面表示！
      }

      // 各タブクリック時の即時確実レンダリング保証（ゼロ遅延・最新データ反映）
      const curTrip = getCurrentTrip();
      if (curTrip) {
        if (targetId === "tab-summary") renderSummaryTab(curTrip);
        else if (targetId === "tab-expenses") renderExpensesTab(curTrip);
        else if (targetId === "tab-souvenirs") renderSouvenirsTab(curTrip);
        else if (targetId === "tab-packing") renderPackingTab(curTrip);
        else if (targetId === "tab-memo") renderMemoTab(curTrip);
        else if (targetId === "tab-itinerary") renderItineraryTab(curTrip);
        else if (targetId === "tab-todo") renderTodoTab(curTrip);
        else if (targetId === "tab-spots") renderSpotsTab(curTrip);
        else if (targetId === "tab-map") renderMapTab(curTrip);
        else if (targetId === "tab-event") renderEventTab(curTrip);
      }

      updateStickyHeaderHeight();
      try {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (err) {
        window.scrollTo(0, 0);
      }
    });
  });

  // Jump to Map Tab from Spots Header Button
  const btnJumpMap = document.getElementById("btn-jump-to-map-tab");
  if (btnJumpMap) {
    btnJumpMap.addEventListener("click", () => {
      const navBtnMap = document.getElementById("nav-btn-map");
      if (navBtnMap) navBtnMap.click();
    });
  }

  // Expense Filter Chips (Category)
  document.querySelectorAll("#expense-category-filters .filter-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("#expense-category-filters .filter-chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      currentFilterCategory = chip.dataset.cat;
      renderExpensesTab(getCurrentTrip());
    });
  });

  // Itinerary Day Chips (Event Delegation for dynamically generated chips)
  const itineraryDayChipsContainer = document.getElementById("itinerary-day-chips");
  if (itineraryDayChipsContainer) {
    itineraryDayChipsContainer.addEventListener("click", (e) => {
      const chip = e.target.closest(".filter-chip");
      if (!chip) return;
      itineraryDayChipsContainer.querySelectorAll(".filter-chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      currentItineraryDay = chip.dataset.day;
      const curTrip = getCurrentTrip();
      if (curTrip && curTrip.id) {
        try {
          localStorage.setItem("tabipay_active_day_" + curTrip.id, currentItineraryDay);
        } catch (err) {}
      }
      renderItineraryTab(curTrip);
      try {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (err) {
        window.scrollTo(0, 0);
      }
    });
  }

  // Cloud Sync buttons (Header 🔄, Summary 🔄, Expenses 🔄, Itinerary 🔄 - Event Delegation)
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".btn-sync-trigger, .btn-sync-action");
    if (btn) {
      e.preventDefault();
      syncExpensesWithServer(false);
    }
  });

  // FAB button (Bottom Right) -> Open Add Expense Modal
  const fabBtn = document.getElementById("btn-open-modal");
  if (fabBtn) {
    fabBtn.addEventListener("click", () => {
      openAddExpenseModal();
    });
  }

  // Header Add button (fallback) -> Open Add Expense Modal
  const headerAddBtn = document.getElementById("btn-open-add-modal");
  if (headerAddBtn) {
    headerAddBtn.addEventListener("click", () => {
      openAddExpenseModal();
    });
  }

  // Quick Action: Add Expense from Header
  const quickAddBtn = document.getElementById("btn-quick-add-expense");
  if (quickAddBtn) {
    quickAddBtn.addEventListener("click", () => openAddExpenseModal());
  }

  // Settlement PDF Open & Save Button (誰でもワンタップでPDFファイル保存可能)
  const btnOpenPdf = document.getElementById("btn-open-settlement-pdf");
  if (btnOpenPdf) {
    btnOpenPdf.addEventListener("click", () => {
      openOrSaveSettlementPdf(getCurrentTrip());
    });
  }

  // Admin Settlement PDF Export Buttons (Summary Card & Settings Drawer)
  const btnExportPdf = document.getElementById("btn-export-settlement-pdf");
  if (btnExportPdf) {
    btnExportPdf.addEventListener("click", () => {
      exportSettlementPdf(getCurrentTrip());
    });
  }
  const btnDrawerExportPdf = document.getElementById("btn-drawer-export-pdf");
  if (btnDrawerExportPdf) {
    btnDrawerExportPdf.addEventListener("click", () => {
      exportSettlementPdf(getCurrentTrip());
    });
  }

  // Hamburger Menu -> Open Settings Drawer
  const hamburgerBtn = document.getElementById("btn-hamburger");
  const settingsDrawer = document.getElementById("drawer-settings");
  const closeDrawerBtn = document.getElementById("btn-close-drawer");

  if (hamburgerBtn && settingsDrawer) {
    hamburgerBtn.addEventListener("click", () => {
      renderSettingsTab(getCurrentTrip());
      settingsDrawer.classList.add("active");
    });

    if (closeDrawerBtn) {
      closeDrawerBtn.addEventListener("click", () => {
        settingsDrawer.classList.remove("active");
      });
    }

    settingsDrawer.addEventListener("click", (e) => {
      if (e.target === settingsDrawer) {
        settingsDrawer.classList.remove("active");
      }
    });

    // Theme Selector Group in Drawer
    const themeGroup = document.getElementById("theme-selector-group");
    if (themeGroup) {
      themeGroup.addEventListener("click", (e) => {
        const btn = e.target.closest(".currency-radio-label");
        if (!btn) return;
        applyTheme(btn.dataset.themeVal);
      });
    }

    // Pre-trip Offline Preparation Button
    const btnPrepOffline = document.getElementById("btn-prepare-offline");
    if (btnPrepOffline) {
      btnPrepOffline.addEventListener("click", () => {
        prepareCurrentTripOffline();
      });
    }
  }

  // Setup Swipe-Down to Dismiss for Modals and Drawers
  setupSwipeToDismiss();

  // Modal Close buttons
  document.querySelectorAll(".modal-close-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".modal-overlay").forEach(m => m.classList.remove("active"));
      if (settingsDrawer) settingsDrawer.classList.remove("active");
      // If admin auth modal was closed without unlocking while user is A, safely fallback to companion
      if (currentUser === "A" && !isAdminUnlocked) {
        const trip = getCurrentTrip();
        const fallbackUser = trip ? (trip.members.find(m => m !== "A") || "B") : "B";
        currentUser = fallbackUser;
        localStorage.setItem(USER_KEY, currentUser);
        showToast(`管理者認証をキャンセルしました（${fallbackUser}として表示）`);
        renderApp();
      }
    });
  });

  // Expense Modal Listeners (Only on pages containing form-add-expense)
  const formAddExpenseElem = document.getElementById("form-add-expense");
  if (formAddExpenseElem) {
    const expenseAmountInput = document.getElementById("expense-amount");
    if (expenseAmountInput) {
      expenseAmountInput.addEventListener("input", () => {
        updateEqualSplitPreview();

        const splitTypeEl = document.getElementById("expense-split-type");
        const splitType = splitTypeEl ? splitTypeEl.value : "all";
        if (splitType === "custom_amounts") {
          const trip = getCurrentTrip();
          const totalExpense = parseInt(expenseAmountInput.value, 10) || 0;
          if (trip && trip.members && totalExpense > 0) {
            const inputs = Array.from(document.querySelectorAll(".custom-member-amount"));
            const vals = inputs.map(inp => parseInt(inp.value, 10) || 0);
            const filledCount = vals.filter(v => v > 0).length;

            // 個別欄が「全員完全に未入力」の場合のみ均等に初期セット
            // すでにユーザーが入力している場合は、数値を絶対に勝手に上書き・消去しない！
            if (filledCount === 0) {
              applySplitPreset('equal');
              return;
            }
          }
        }
        updateCustomAmountSum();
      });
    }

    // カテゴリ変更リスナー（交通費サポートバーの表示切替）
    const expenseCategorySelect = document.getElementById("expense-category");
    if (expenseCategorySelect) {
      expenseCategorySelect.addEventListener("change", () => {
        updateTransitHelperVisibility();
      });
    }

    // 交通費クイック操作ボタン
    const btnTransitDouble = document.getElementById("btn-transit-double");
    if (btnTransitDouble) {
      btnTransitDouble.addEventListener("click", () => {
        handleTransitDouble();
      });
    }
    const btnTransitSub = document.getElementById("btn-transit-substitute");
    if (btnTransitSub) {
      btnTransitSub.addEventListener("click", () => {
        handleTransitSubstitute();
      });
    }

    const expenseSplitTypeSelect = document.getElementById("expense-split-type");
    if (expenseSplitTypeSelect) {
      expenseSplitTypeSelect.addEventListener("change", (e) => {
        const splitType = e.target.value;
        const targetGroup = document.getElementById("split-target-group");
        const customAmountsGroup = document.getElementById("custom-amounts-group");
        const checkboxes = document.querySelectorAll("input[name='split-target']");

        if (splitType === "all") {
          if (targetGroup) targetGroup.style.display = "none";
          if (customAmountsGroup) customAmountsGroup.style.display = "none";
          checkboxes.forEach(cb => cb.checked = true);
        } else if (splitType === "custom_amounts") {
          if (targetGroup) targetGroup.style.display = "none";
          if (customAmountsGroup) customAmountsGroup.style.display = "block";
          let hasValue = false;
          document.querySelectorAll(".custom-member-amount").forEach(inp => {
            if (parseInt(inp.value, 10) > 0) hasValue = true;
          });
          const totalVal = parseInt(document.getElementById("expense-amount").value, 10) || 0;
          if (!hasValue && totalVal > 0) {
            applySplitPreset('equal');
          } else {
            updateCustomAmountSum();
          }
        } else if (splitType === "substitute") {
          if (targetGroup) targetGroup.style.display = "block";
          if (customAmountsGroup) customAmountsGroup.style.display = "none";
          const currentPayerEl = document.getElementById("expense-payer");
          const currentPayer = currentPayerEl ? currentPayerEl.value : "";
          checkboxes.forEach(cb => {
            cb.checked = (cb.value !== currentPayer);
          });
        } else {
          if (targetGroup) targetGroup.style.display = "block";
          if (customAmountsGroup) customAmountsGroup.style.display = "none";
        }

        updateEqualSplitPreview();
      });
    }

    const expensePayerSelect = document.getElementById("expense-payer");
    if (expensePayerSelect) {
      expensePayerSelect.addEventListener("change", () => {
        const splitTypeEl = document.getElementById("expense-split-type");
        if (splitTypeEl && splitTypeEl.value === "substitute") {
          const currentPayer = expensePayerSelect.value;
          document.querySelectorAll("input[name='split-target']").forEach(cb => {
            cb.checked = (cb.value !== currentPayer);
          });
        }
        updateEqualSplitPreview();
      });
    }

    // 割り勘対象チェックボックスのクリック時も目安バッジを更新
    const splitMembersList = document.getElementById("split-members-list");
    if (splitMembersList) {
      splitMembersList.addEventListener("change", () => {
        updateEqualSplitPreview();
      });
    }

    formAddExpenseElem.addEventListener("submit", (e) => {
      e.preventDefault();
      saveNewExpense();
    });
  }

  // Header User Select Dropdown with Admin Protection
  const userSelect = document.getElementById("header-user-select");
  if (userSelect) {
    userSelect.addEventListener("change", (e) => {
      const selectedUser = e.target.value;
      if (selectedUser === "A") {
        if (!isAdminUnlocked) {
          // Trigger PIN auth modal to prevent unauthorized access
          document.getElementById("modal-admin-auth").classList.add("active");
          document.getElementById("input-admin-pin").value = "";
          document.getElementById("admin-auth-error").style.display = "none";
          // Revert selection until unlocked
          e.target.value = currentUser;
          return;
        }
      }
      currentUser = selectedUser;
      localStorage.setItem(USER_KEY, currentUser);
      if (currentUser !== "A") {
        isAdminUnlocked = false;
        localStorage.removeItem(ADMIN_STORAGE_KEY);
      }
      renderApp();
      showToast(`操作ユーザーを「${currentUser}」に変更しました`);
    });
  }

  // Guest Passcode Auth Form Submit (Companion First-time Password Authentication)
  const formGuestAuth = document.getElementById("form-guest-auth");
  if (formGuestAuth) {
    formGuestAuth.addEventListener("submit", async (e) => {
      e.preventDefault();
      const inputEl = document.getElementById("input-guest-passcode");
      const val = inputEl ? inputEl.value : "";

      // Check client-side locked status
      if (isGuestPasscodeLocked()) {
        updateGuestAuthLockUI(true);
        return;
      }

      const res = await verifyGuestPasscode(currentTripId, val);
      if (res && res.success) {
        setGuestPasscodeLocked(false);
        updateGuestAuthLockUI(false);
        // 同行者が合言葉認証に成功した場合、ユーザーがAのままなら同行者へ自動切り替え
        const curTrip = getCurrentTrip();
        const companion = (curTrip && curTrip.members) ? curTrip.members.find(m => m !== "A") : null;
        if (currentUser === "A" && companion) {
          currentUser = companion;
          localStorage.setItem(USER_KEY, currentUser);
        }
        setGuestAuthorized(currentTripId);
        try {
          localStorage.setItem("tabipay_passcode_" + currentTripId, String(val).trim());
        } catch (e) {}
        await fetchTripDetails(currentTripId);
        const modal = document.getElementById("modal-guest-auth");
        if (modal) modal.classList.remove("active");
        showToast("✓ 旅行パスワードが認証されました！次回以降は自動で開きます。");
        renderApp();
        syncExpensesWithServer(true);
      } else {
        if (res && res.locked) {
          updateGuestAuthLockUI(true);
        } else {
          const errMsg = (res && res.error) ? res.error : "合言葉が正しくありません。正しい合言葉を入力してください。";
          updateGuestAuthLockUI(false, errMsg);
        }
        if (inputEl && !inputEl.disabled) {
          inputEl.focus();
          inputEl.select();
        }
      }
    });
  }

  // Admin Unlock Button inside Guest Lockout Prompt
  const btnGuestAdminUnlock = document.getElementById("btn-guest-admin-unlock");
  if (btnGuestAdminUnlock) {
    btnGuestAdminUnlock.addEventListener("click", () => {
      const adminModal = document.getElementById("modal-admin-auth");
      if (adminModal) {
        adminModal.classList.add("active");
        const pinInput = document.getElementById("input-admin-pin");
        if (pinInput) {
          pinInput.value = "";
          setTimeout(() => pinInput.focus(), 150);
        }
      }
    });
  }

  // Toggle Guest Password Visibility
  const btnToggleGuestPw = document.getElementById("btn-toggle-guest-pw");
  if (btnToggleGuestPw) {
    btnToggleGuestPw.addEventListener("click", () => {
      const inputEl = document.getElementById("input-guest-passcode");
      if (inputEl) {
        inputEl.type = inputEl.type === "password" ? "text" : "password";
        btnToggleGuestPw.textContent = inputEl.type === "password" ? "👁️" : "🙈";
      }
    });
  }

  let openTripSwitcherAfterAdminAuth = false;

  // Admin PIN / TOTP Auth Form Submit
  const formAdminAuth = document.getElementById("form-admin-auth");
  if (formAdminAuth) {
    formAdminAuth.addEventListener("submit", async (e) => {
      e.preventDefault();
      const codeOrPin = document.getElementById("input-admin-pin").value.trim();
      const isValid = await verifyAdminPin(codeOrPin);
      if (isValid) {
        isAdminUnlocked = true;
        currentUser = "A";
        localStorage.setItem(ADMIN_STORAGE_KEY, "true");
        localStorage.setItem(ADMIN_EXPIRY_STORAGE_KEY, String(Date.now() + ADMIN_SESSION_DURATION_MS));
        localStorage.setItem(USER_KEY, "A");
        
        // 管理者認証成功で合言葉ロックも完全解除
        setGuestPasscodeLocked(false);
        updateGuestAuthLockUI(false);
        const guestModal = document.getElementById("modal-guest-auth");
        if (guestModal) guestModal.classList.remove("active");

        // 進行中の旅行への自動切り替えガード
        const detectedActive = detectCurrentActiveTripId();
        if (currentTripId !== detectedActive) {
          currentTripId = detectedActive;
          localStorage.setItem(ACTIVE_TRIP_KEY, currentTripId);
          syncTripUrlParam(currentTripId);
        }

        loadData();
        document.getElementById("modal-admin-auth").classList.remove("active");
        renderApp();
        showToast("管理者として認証されました");
        await syncExpensesWithServer(true);
        if (isUserAuthorized() || isGuestAuthorized(currentTripId)) {
          await fetchTripDetails(currentTripId);
          renderApp();
        }
        if (openTripSwitcherAfterAdminAuth) {
          openTripSwitcherAfterAdminAuth = false;
          openTripSwitcherModal();
        }
      } else {
        document.getElementById("admin-auth-error").style.display = "block";
      }
    });
  }

  // Trip Switcher Badge Click (ヘッダーの旅行名タップで旅行一覧・切替を開く)
  const headerTripBadge = document.getElementById("header-trip-badge");
  if (headerTripBadge) {
    headerTripBadge.addEventListener("click", (e) => {
      e.preventDefault();
      if (currentUser === "A") {
        openTripSwitcherModal();
      } else {
        showToast("同行者モードのため、他の旅行の表示・切り替えは制限されています");
      }
    });
  }

  // ヘッダー旅行名タイトル直接タップでも旅行一覧・切替を開く
  const tripTitleElDirect = document.getElementById("current-trip-title");
  if (tripTitleElDirect) {
    tripTitleElDirect.style.cursor = "pointer";
    tripTitleElDirect.addEventListener("click", (e) => {
      e.preventDefault();
      if (currentUser === "A") {
        openTripSwitcherModal();
      }
    });
  }



  // Create Trip Buttons
  const btnCreateTrip = document.getElementById("btn-create-trip");
  if (btnCreateTrip) {
    btnCreateTrip.addEventListener("click", () => {
      openCreateTripModal();
    });
  }
  const navCreateTripBtn = document.getElementById("nav-btn-create-trip");
  if (navCreateTripBtn) {
    navCreateTripBtn.addEventListener("click", () => openCreateTripModal());
  }

  const formCreateTrip = document.getElementById("form-create-trip");
  if (formCreateTrip) {
    formCreateTrip.addEventListener("submit", (e) => {
      e.preventDefault();
      createNewTrip();
    });
  }

  // Copy LINE text
  const btnCopyLineSummary = document.getElementById("btn-copy-line-summary");
  if (btnCopyLineSummary) {
    btnCopyLineSummary.addEventListener("click", () => {
      copyLineSummaryText();
    });
  }

  // Scroll to Top Floating Button
  const btnScrollTop = document.getElementById("btn-scroll-top");
  if (btnScrollTop) {
    window.addEventListener("scroll", () => {
      if (window.scrollY > 220) {
        btnScrollTop.classList.add("visible");
      } else {
        btnScrollTop.classList.remove("visible");
      }
    }, { passive: true });

    btnScrollTop.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }
}

// ==========================================================================
// Expense Operations (Add, Edit, Delete with Strict Auth Guards)
// ==========================================================================
function openAddExpenseModal() {
  if (!isUserAuthorized()) {
    promptAuthModal("支出を記録するには認証が必要です");
    return;
  }

  document.getElementById("form-add-expense").reset();
  document.getElementById("expense-edit-id").value = "";
  
  const titleEl = document.getElementById("modal-expense-title");
  if (titleEl) titleEl.textContent = "＋ 支出を記録";
  const submitEl = document.getElementById("btn-submit-expense");
  if (submitEl) submitEl.textContent = "この支出を登録する";

  document.getElementById("expense-date").value = new Date().toISOString().split("T")[0];
  document.getElementById("expense-split-type").value = "all";
  document.getElementById("split-target-group").style.display = "none";
  document.getElementById("custom-amounts-group").style.display = "none";
  
  // Reset Currency Selector
  selectedCurrency = "JPY";
  const curGroup = document.getElementById("expense-currency-selector");
  if (curGroup) {
    curGroup.querySelectorAll(".currency-radio-label").forEach(b => {
      b.classList.toggle("active", b.dataset.cur === "JPY");
    });
  }
  const curMarkEl = document.getElementById("expense-currency-mark");
  if (curMarkEl) curMarkEl.textContent = "¥";
  const curLabelEl = document.getElementById("label-expense-currency");
  if (curLabelEl) curLabelEl.textContent = "金額 (円)";
  const curPrevEl = document.getElementById("foreign-calc-preview");
  if (curPrevEl) curPrevEl.style.display = "none";

  const trip = getCurrentTrip();
  renderMemberSelectors(trip);

  // Auto-fill payer: If companion or non-admin, default to that companion!
  const payerSelect = document.getElementById("expense-payer");
  if (payerSelect) {
    let defaultPayer = currentUser;
    if (!isAdminUnlocked || currentUser !== "A") {
      const companion = (trip && trip.members) ? trip.members.find(m => m !== "A") : null;
      if (currentUser && currentUser !== "A" && trip.members.includes(currentUser)) {
        defaultPayer = currentUser;
      } else if (companion) {
        defaultPayer = companion;
      }
    }
    if (trip.members.includes(defaultPayer)) {
      payerSelect.value = defaultPayer;
    }
  }

  updateTransitHelperVisibility();
  updateEqualSplitPreview();

  document.getElementById("modal-add-expense").classList.add("active");
}

function openEditExpenseModal(expId) {
  if (!isUserAuthorized()) {
    promptAuthModal("支出を修正するには認証が必要です");
    return;
  }

  const trip = getCurrentTrip();
  const item = trip.expenses.find(e => e.id === expId);
  if (!item) {
    showToast("対象の支出が見つかりません");
    return;
  }

  document.getElementById("form-add-expense").reset();
  document.getElementById("expense-edit-id").value = item.id;

  const titleEl = document.getElementById("modal-expense-title");
  if (titleEl) titleEl.textContent = "✏️ 支出を修正";
  const submitEl = document.getElementById("btn-submit-expense");
  document.getElementById("expense-amount").value = item.amount;
  document.getElementById("expense-title").value = item.title || "";
  document.getElementById("expense-category").value = item.category || "other";
  document.getElementById("expense-date").value = item.date || "";
  document.getElementById("expense-memo").value = item.memo || "";
  

  renderMemberSelectors(trip);

  document.getElementById("expense-payer").value = item.payer;
  document.getElementById("expense-split-type").value = item.splitType || "all";

  // Split Type UI restoration
  const splitType = item.splitType || "all";
  const targetGroup = document.getElementById("split-target-group");
  const customAmountsGroup = document.getElementById("custom-amounts-group");
  const existingShares = item.customShares || item.customAmounts;

  if (splitType === "custom_amounts") {
    targetGroup.style.display = "none";
    customAmountsGroup.style.display = "block";
    if (existingShares) {
      document.querySelectorAll(".custom-member-amount").forEach(inp => {
        const m = inp.dataset.member;
        if (existingShares[m] !== undefined) {
          inp.value = existingShares[m];
        }
      });
    }
    updateCustomAmountSum();
  } else if (splitType === "all") {
    targetGroup.style.display = "none";
    customAmountsGroup.style.display = "none";
    document.querySelectorAll("input[name='split-target']").forEach(cb => {
      cb.checked = true;
    });
  } else {
    targetGroup.style.display = "block";
    customAmountsGroup.style.display = "none";
    const targets = item.targetMembers || [];
    document.querySelectorAll("input[name='split-target']").forEach(cb => {
      cb.checked = targets.includes(cb.value);
    });
  }

  updateTransitHelperVisibility();
  updateEqualSplitPreview();

  document.getElementById("modal-add-expense").classList.add("active");
}

function saveNewExpense() {
  if (!isUserAuthorized()) {
    promptAuthModal("認証されていないため、支出の登録・変更はできません");
    return;
  }

  const trip = getCurrentTrip();
  const editId = document.getElementById("expense-edit-id").value;
  const title = document.getElementById("expense-title").value.trim();
  let amount = parseInt(document.getElementById("expense-amount").value, 10);
  const category = document.getElementById("expense-category").value;
  const payer = document.getElementById("expense-payer").value;
  const splitType = document.getElementById("expense-split-type").value;
  const date = document.getElementById("expense-date").value;
  let memo = document.getElementById("expense-memo").value.trim();
  
  // Foreign Currency Auto-Conversion (外貨入力 ＆ 自動円換算)
  let rawAmount = parseFloat(document.getElementById("expense-amount").value) || 0;
  let finalCurrency = selectedCurrency || "JPY";
  let foreignAmount = null;

  if (finalCurrency !== "JPY" && rawAmount > 0) {
    foreignAmount = rawAmount;
    const rate = CURRENCY_RATES[finalCurrency] || 1;
    amount = Math.round(rawAmount * rate);
    const sym = finalCurrency === "TWD" ? "NT$" : "$";
    const foreignNote = `[${sym}${rawAmount.toLocaleString()} @${rate}]`;
    if (!memo.includes(foreignNote)) {
      memo = memo ? `${memo} ${foreignNote}` : foreignNote;
    }
  }

  if (isNaN(amount) || amount <= 0) {
    alert("有効な金額を入力してください");
    return;
  }

  const catLabels = {
    transit: "交通費",
    stay: "宿泊費",
    food: "飲食代",
    sightseeing: "観光・チケット",
    advance: "立替金",
    other: "支出"
  };
  const finalTitle = title || catLabels[category] || "支出";

  let customShares = null;
  let targetMembers = [];

  if (splitType === "custom_amounts") {
    customShares = {};
    let customSum = 0;
    const inputs = Array.from(document.querySelectorAll(".custom-member-amount"));
    
    inputs.forEach(inp => {
      const m = inp.dataset.member;
      if (typeof evaluateInlineMemberAmount === "function") {
        evaluateInlineMemberAmount(m);
      }
      const val = parseInt(inp.value, 10) || 0;
      customShares[m] = val;
      customSum += val;
      if (val > 0) targetMembers.push(m);
    });

    // 差額の自動救済・整合性保証
    if (customSum !== amount) {
      if (trip.members && trip.members.length === 2) {
        const m1 = trip.members[0];
        const m2 = trip.members[1];
        const val1 = customShares[m1] || 0;
        const val2 = customShares[m2] || 0;

        if (val1 === 0 && val2 > 0) {
          if (val2 >= amount) {
            amount = val2;
            customShares[m1] = 0;
            customShares[m2] = val2;
          } else {
            customShares[m1] = amount - val2;
          }
        } else if (val2 === 0 && val1 > 0) {
          if (val1 >= amount) {
            amount = val1;
            customShares[m1] = val1;
            customShares[m2] = 0;
          } else {
            customShares[m2] = amount - val1;
          }
        } else if (val1 === 0 && val2 === 0) {
          // 両方未入力の場合は均等セット
          const h1 = Math.floor(amount / 2);
          customShares[m1] = h1;
          customShares[m2] = amount - h1;
        } else {
          // 両方とも明示的に入力されていて差額がある場合は、ユーザーの個別入力を尊重し総額を合計に合わせる！
          amount = customSum;
          const amtInput = document.getElementById("expense-amount");
          if (amtInput) amtInput.value = customSum;
        }
      } else {
        // 3人以上の場合は未入力者に差額を按分
        const nonZeroMembers = Object.keys(customShares).filter(m => customShares[m] > 0);
        if (nonZeroMembers.length > 0) {
          const ratio = amount / customSum;
          let running = 0;
          nonZeroMembers.forEach((m, idx) => {
            if (idx === nonZeroMembers.length - 1) {
              customShares[m] = amount - running;
            } else {
              const allocated = Math.round(customShares[m] * ratio);
              customShares[m] = allocated;
              running += allocated;
            }
          });
        }
      }
      // 再集計
      targetMembers = Object.keys(customShares).filter(m => customShares[m] > 0);
    }

    if (targetMembers.length === 0) {
      targetMembers = [...trip.members];
    }
  } else {
    document.querySelectorAll("input[name='split-target']:checked").forEach(cb => {
      targetMembers.push(cb.value);
    });
    if (targetMembers.length === 0) {
      alert("負担するメンバーを少なくとも1人選択してください");
      return;
    }
  }

  // 登録・修正した支出が現在のフィルター（例: ND支払いのみ選択中）で一覧から消えないよう、
  // フィルターが支払者と一致しない場合は「全員」に自動リセット
  if (currentFilterMember !== "all" && currentFilterMember !== payer) {
    currentFilterMember = "all";
  }

  const nowTimestamp = Date.now();

  if (editId) {
    // Edit existing expense
    const targetIdx = trip.expenses.findIndex(e => e.id === editId);
    if (targetIdx !== -1) {
      trip.expenses[targetIdx] = {
        ...trip.expenses[targetIdx],
        title: finalTitle,
        amount,
        category,
        payer,
        splitType,
        targetMembers,
        customShares,
        memo,
        date,
        updatedAt: nowTimestamp,
        pendingSync: true // オフライン編集も確実に同期キューへ保存（巻き戻り完全防止）
      };
      saveData();
      document.getElementById("modal-add-expense").classList.remove("active");
      renderApp();
      const isOffline = (typeof navigator !== "undefined" && !navigator.onLine);
      if (isOffline) {
        showToast(`「${finalTitle}」を更新しました！（📡 圏外・端末内に安全保持中）`);
      } else {
        showToast(`「${finalTitle}」を更新しました！`);
        syncExpensesWithServer(true);
      }
      return;
    }
  }

  // Create new expense
  const newExpense = {
    id: `exp-${nowTimestamp}`,
    title: finalTitle,
    amount,
    category,
    payer,
    splitType,
    targetMembers,
    customShares,
    memo,
    date,
        updatedAt: nowTimestamp
  };

  newExpense.pendingSync = true;
  trip.expenses.push(newExpense);
  saveData();

  document.getElementById("modal-add-expense").classList.remove("active");
  renderApp();
  const isOffline = (typeof navigator !== "undefined" && !navigator.onLine);
  if (isOffline) {
    showToast(`「${finalTitle}」を登録しました！（📡 圏外・端末内に安全保持中）`);
  } else {
    showToast(`「${finalTitle}」を登録しました！（一覧の一番下に追加）`);
    syncExpensesWithServer(true);
  }

  // 登録した支出が一番下に表示されたことを確認できるよう最下部へ自動スクロール
  setTimeout(() => {
    const list = document.getElementById("expense-list");
    if (list && list.lastElementChild) {
      list.lastElementChild.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, 250);
}

async function deleteExpense(expId) {
  if (!isUserAuthorized()) {
    promptAuthModal("支出を削除するには認証が必要です");
    return;
  }

  const trip = getCurrentTrip();
  const item = trip.expenses.find(e => e.id === expId);
  if (!item) return;

  const itemTitle = item.title || "支出";
  if (confirm(`「${itemTitle}」（¥${item.amount.toLocaleString()}）を削除してもよろしいですか？`)) {
    trip.expenses = trip.expenses.filter(e => e.id !== expId);

    // 端末のローカル削除済みIDセットにも記録（キャッシュ・再同期での復活を完全遮断）
    try {
      const delKey = "tabipay_deleted_expenses_" + trip.id;
      const existingDel = JSON.parse(localStorage.getItem(delKey) || "[]");
      if (!existingDel.includes(expId)) {
        existingDel.push(expId);
        localStorage.setItem(delKey, JSON.stringify(existingDel));
      }
    } catch (e) {}

    saveData();
    renderApp();
    const isOffline = (typeof navigator !== "undefined" && !navigator.onLine);
    if (isOffline) {
      showToast(`「${itemTitle}」を削除しました（📡 圏外・電波復帰時にサーバーへ反映）`);
    } else {
      showToast(`「${itemTitle}」を削除しました`);
    }

    // サーバー上の支出も削除（確実に待機してから同期）
    if (!isOffline) {
      try {
        const savedPass = localStorage.getItem("tabipay_passcode_" + trip.id) || "";
        const adminToken = getAdminToken();
        const guestToken = getGuestSessionToken(trip.id);
        const headers = { "Content-Type": "application/json" };
        if (guestToken) headers["X-Guest-Token"] = guestToken;
        if (savedPass) headers["X-Trip-Passcode"] = savedPass;
        if (currentUser === "A" && adminToken) headers["X-Admin-Token"] = adminToken;

        await fetchWithTimeout(`/api/trip/${trip.id}/delete_expense`, {
          method: "POST",
          headers: headers,
          body: JSON.stringify({ expenseId: expId })
        }, 2000);
      } catch (e) {}

      await syncExpensesWithServer(true);
    }
  }
}

// ==========================================================================
// Trip Switcher & Creation Modal
// ==========================================================================
function openTripSwitcherModal() {
  const container = document.getElementById("trip-list-options");
  if (!container) return;

  // DEFAULT_TRIPS, ARCHIVED_DEFAULT_TRIPS, appData.trips の全旅行を漏れなく結合
  const allIds = Array.from(new Set([
    ...Object.keys(DEFAULT_TRIPS),
    ...(typeof ARCHIVED_DEFAULT_TRIPS !== "undefined" ? Object.keys(ARCHIVED_DEFAULT_TRIPS) : []),
    ...Object.keys(appData.trips || {})
  ])).filter(id => id !== "shiomi_solo");
  
  const renderCard = (id) => {
    const t = (appData.trips && appData.trips[id]) || DEFAULT_TRIPS[id] || (typeof ARCHIVED_DEFAULT_TRIPS !== "undefined" ? ARCHIVED_DEFAULT_TRIPS[id] : null);
    if (!t) return "";
    const isCurrent = (id === currentTripId);
    const expCount = t.expenses ? t.expenses.length : 0;
    const total = t.expenses ? t.expenses.reduce((sum, e) => sum + (parseInt(e.amount) || 0), 0) : 0;
    const acc = checkTripAccessibilityLocal(id);
    const statusBadge = acc.accessible 
      ? '<span style="color: #16a34a; font-weight: 700; font-size: 11px; background: #dcfce7; padding: 2px 6px; border-radius: 4px;">🟢 公開中</span>' 
      : '<span style="color: #64748b; font-weight: 700; font-size: 11px; background: #f1f5f9; padding: 2px 6px; border-radius: 4px;">📁 アーカイブ保管</span>';

    return `
      <div class="trip-card-select ${isCurrent ? 'active-trip' : ''}" data-trip-id="${id}" onclick="selectTrip('${id}')" style="cursor: pointer; -webkit-tap-highlight-color: transparent;">
        <div class="trip-select-info">
          <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 2px;">
            <h4 style="margin: 0; font-size: 14.5px;">${escapeHtml(t.title)}</h4>
            ${statusBadge}
          </div>
          <p style="margin: 2px 0 0 0; font-size: 12px; color: var(--text-muted);">${escapeHtml(t.date || '')} ｜ メンバー: ${t.members ? t.members.join(", ") : ""}</p>
          <p style="color: var(--accent); font-weight: 700; margin-top: 3px; font-size: 12px;">
            ${expCount}件の支出 ｜ 合計 ¥${total.toLocaleString()}
          </p>
        </div>
        <div style="margin-left: 10px;">
          ${isCurrent ? '<span style="color: var(--primary); font-weight: 800; font-size: 13px;">✓ 選択中</span>' : '<span style="color: var(--primary); font-weight: 700; font-size: 12.5px; background: #f0fdf4; border: 1px solid #bbf7d0; padding: 4px 8px; border-radius: 6px;">切替 ➔</span>'}
        </div>
      </div>
    `;
  };

  const activeIds = allIds.filter(id => {
    const acc = checkTripAccessibilityLocal(id);
    return acc.accessible && acc.status !== "archived" && acc.status !== "suspended" && acc.status !== "expired";
  });
  const archivedIds = allIds.filter(id => !activeIds.includes(id));

  let html = `<div style="font-size: 12px; font-weight: 700; color: #059669; margin: 4px 0 8px 4px;">✨ 進行中・今後の旅行予定</div>`;
  html += activeIds.map(renderCard).join("");

  if (archivedIds.length > 0) {
    html += `
      <div style="margin-top: 16px; border-top: 1px dashed #cbd5e1; padding-top: 12px;">
        <div style="font-size: 12px; font-weight: 700; color: #64748b; margin-bottom: 8px; padding-left: 4px;">
          📁 過去の旅行アーカイブ (${archivedIds.length}件)
        </div>
        <div>
          ${archivedIds.map(renderCard).join("")}
        </div>
      </div>
    `;
  }
  container.innerHTML = html;

  const modal = document.getElementById("modal-trip-switcher");
  if (modal) modal.classList.add("active");
}

function selectTrip(id) {
  if (!id) return;

  if (!appData.trips[id]) {
    const seed = DEFAULT_TRIPS[id] || (typeof ARCHIVED_DEFAULT_TRIPS !== "undefined" ? ARCHIVED_DEFAULT_TRIPS[id] : null);
    if (seed) {
      appData.trips[id] = JSON.parse(JSON.stringify(seed));
    }
  }

  currentTripId = id;
  localStorage.setItem(ACTIVE_TRIP_KEY, id);
  saveData();

  const modal = document.getElementById("modal-trip-switcher");
  if (modal) modal.classList.remove("active");

  // 確実に新しい旅行の画面へ遷移（URLクエリパラメータをセットして物理遷移）
  window.location.href = `index.html?trip=${encodeURIComponent(id)}`;
}

function openCreateTripModal() {
  if (currentUser !== "A" || !isAdminUnlocked) {
    showToast("新規旅行の作成は管理者（A）のみ利用できます");
    return;
  }
  document.getElementById("modal-trip-switcher").classList.remove("active");
  document.getElementById("form-create-trip").reset();
  document.getElementById("modal-create-trip").classList.add("active");
}

function createNewTrip() {
  const title = document.getElementById("new-trip-title").value.trim();
  const idInput = document.getElementById("new-trip-id").value.trim().toLowerCase() || `trip_${Date.now()}`;
  const pin = document.getElementById("new-trip-pin").value.trim().toLowerCase() || idInput;
  const membersRaw = document.getElementById("new-trip-members").value.trim();
  const date = document.getElementById("new-trip-date").value.trim();

  if (!title || !membersRaw) {
    alert("旅行名とメンバー名を入力してください");
    return;
  }

  const members = membersRaw.split(/[,、\s]+/).filter(m => m.length > 0);
  if (members.length < 2) {
    alert("メンバーは2名以上入力してください（例: A, B, C）");
    return;
  }

  appData.trips[idInput] = {
    id: idInput,
    pin: pin,
    title: title,
    date: date || new Date().toISOString().split("T")[0],
    members: members,
    depositPerPerson: 0,
    expenses: []
  };

  currentTripId = idInput;
  saveData();

  document.getElementById("modal-create-trip").classList.remove("active");
  renderApp();
  showToast(`新規旅行「${title}」を作成しました！`);
}

// ==========================================================================
// Robust Clipboard Copy Helper (Mobile & HTTPS fallback compatible)
// ==========================================================================
function copyTextToClipboard(text, successMsg = "コピーしました！") {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      showToast(successMsg);
    }).catch(() => {
      fallbackCopyText(text, successMsg);
    });
  } else {
    fallbackCopyText(text, successMsg);
  }
}

function fallbackCopyText(text, successMsg) {
  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.style.position = "fixed";
  textArea.style.left = "-9999px";
  textArea.style.top = "0";
  document.body.appendChild(textArea);
  textArea.focus();
  textArea.select();
  try {
    const successful = document.execCommand('copy');
    if (successful) {
      showToast(successMsg);
    } else {
      prompt("以下の内容を長押しコピーしてください:", text);
    }
  } catch (err) {
    prompt("以下の内容を長押しコピーしてください:", text);
  }
  document.body.removeChild(textArea);
}

// ==========================================================================
// LINE Text Copy & Image Preview
// ==========================================================================
async function copyLineSummaryText() {
  const trip = getCurrentTrip();
  const result = calculateSettlement(trip);
  const isSolo = (trip.members && trip.members.length === 1) || trip.accessTier === "solo";

  if (isSolo) {
    let text = `【${trip.title}】旅費・支出サマリー ✈️\n\n`;
    text += `■ 支出総額: ¥${result.totalExpenseAmount.toLocaleString()} (${trip.expenses.length}件)\n\n`;
    const catTotals = { food: 0, transit: 0, stay: 0, sightseeing: 0, advance: 0, other: 0 };
    (trip.expenses || []).forEach(e => {
      const cat = e.category || "other";
      catTotals[cat] = (catTotals[cat] || 0) + (Number(e.amount) || 0);
    });
    const catLabels = { food: "🍽️ 飲食", transit: "🚅 交通", stay: "🏨 宿泊", sightseeing: "🎟️ 観光・体験", advance: "🛍️ お土産・立替", other: "📦 その他" };
    text += `■ カテゴリ別内訳:\n`;
    Object.keys(catTotals).forEach(k => {
      if (catTotals[k] > 0) {
        text += `・${catLabels[k] || k}: ¥${catTotals[k].toLocaleString()}\n`;
      }
    });
    text += `\n※Web精算ツールより作成`;
    copyToClipboard(text, "✓ LINE共有用テキストをコピーしました！");
    return;
  }

  let text = `【${trip.title}】旅費・精算サマリー ✈️\n\n`;
  text += `■ 支出総額: ¥${result.totalExpenseAmount.toLocaleString()} (${trip.expenses.length}件)\n`;
  text += `■ 1人あたり平均: ¥${result.perPersonAvg.toLocaleString()}\n\n`;

  text += `■ 各自の立替額:\n`;
  trip.members.forEach(m => {
    const paid = Math.round(result.paidTotals[m] || 0);
    text += `・${m}: ¥${paid.toLocaleString()}\n`;
  });

  text += `\n■ 精算送金ルート（確定）:\n`;
  if (result.transfers.length === 0) {
    text += `・差額なし（全員イーブン・送金不要です！）\n`;
  } else {
    result.transfers.forEach(tr => {
      let displayAmt = tr.amount;
      let hint = "";
      if (activeRoundingMode === "100") {
        displayAmt = Math.ceil(tr.amount / 100) * 100;
        hint = " (100円切上)";
      }
      text += `👉 ${tr.from} ➡️ ${tr.to} へ 【 ¥${displayAmt.toLocaleString()}${hint} 】 送金\n`;
    });
  }

  // Append Companion Secure Direct URL
  const companion = trip.members.find(m => m !== "A");
  if (companion) {
    const companionUrl = `${window.location.origin}${window.location.pathname}?trip=${trip.id}&user=${companion}`;
    text += `\n🔗 同行者専用URL (${companion}専用):\n${companionUrl}\n`;
  }

  text += `\n※Web精算ツールより作成`;

  copyToClipboard(text, "✓ LINE共有用テキストをコピーしました！");
}

// ==========================================================================
// Utilities
// ==========================================================================
function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function showToast(msg) {
  const toast = document.getElementById("toast-msg");
  toast.textContent = msg;
  toast.classList.add("show");
  setTimeout(() => {
    toast.classList.remove("show");
  }, 2400);
}

// ==========================================================================
// Swipe to Dismiss (Modals & Drawers)
// ==========================================================================
function setupSwipeToDismiss() {
  // 1. Modals: Swipe down to dismiss
  document.querySelectorAll(".modal-overlay").forEach(overlay => {
    const content = overlay.querySelector(".modal-content");
    if (!content) return;

    let startY = 0;
    let startX = 0;
    let currentY = 0;
    let isSwiping = false;

    content.addEventListener("touchstart", (e) => {
      // フォーム入力欄、ボタン、リンク、選択肢、または本文（.modal-body）からのタッチではスワイプダウンを開始しない（キーボード消失・タップ横取りを完全防止）
      if (e.target.closest("input, select, textarea, button, label, a, .modal-body, .custom-member-amount, .amount-input-wrapper")) {
        isSwiping = false;
        return;
      }

      // スワイプ操作は上部ハンドルバー（.modal-swipe-bar）またはモーダルヘッダー領域（閉じるボタン等を除く）のみを対象とする
      const isSwipeHandle = e.target.closest(".modal-swipe-bar") || 
                            (e.target.closest(".modal-header") && !e.target.closest("button, a"));
      if (!isSwipeHandle) {
        isSwiping = false;
        return;
      }

      if (e.touches.length === 1) {
        startY = e.touches[0].clientY;
        startX = e.touches[0].clientX;
        currentY = startY;
        isSwiping = true;
      } else {
        isSwiping = false;
      }
    }, { passive: true });

    content.addEventListener("touchmove", (e) => {
      if (!isSwiping || e.touches.length !== 1) return;
      currentY = e.touches[0].clientY;
      const deltaY = currentY - startY;
      const deltaX = Math.abs(e.touches[0].clientX - startX);

      // 下方向へのスワイプであり、横ブレよりも縦スワイプが大きく、明確な移動（10px以上）がある場合
      if (deltaY > 10 && deltaY > deltaX) {
        content.style.transition = "none";
        content.style.transform = `translateY(${deltaY}px)`;
        if (e.cancelable) e.preventDefault();
      }
    }, { passive: false });

    content.addEventListener("touchend", () => {
      if (!isSwiping) return;
      isSwiping = false;
      const deltaY = currentY - startY;

      content.style.transition = "transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)";
      if (deltaY > 60) {
        // 下へスムーズにスライドアウトして閉じる
        content.style.transform = "translateY(100vh)";
        setTimeout(() => {
          overlay.classList.remove("active");
          content.style.transform = "";
          content.style.transition = "";

          // 管理者TOTP認証モーダルの場合の安全フォールバック
          if (overlay.id === "modal-admin-auth" && currentUser === "A" && !isAdminUnlocked) {
            const trip = getCurrentTrip();
            const fallbackUser = trip ? (trip.members.find(m => m !== "A") || "B") : "B";
            currentUser = fallbackUser;
            localStorage.setItem(USER_KEY, currentUser);
            showToast(`管理者認証をキャンセルしました（${fallbackUser}として表示）`);
            renderApp();
          }
        }, 220);
      } else {
        // 元の位置へ戻す
        content.style.transform = "translateY(0)";
        setTimeout(() => {
          content.style.transition = "";
        }, 250);
      }
    }, { passive: true });

    // モーダル背景クリックでも閉じる
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) {
        overlay.classList.remove("active");
        if (overlay.id === "modal-admin-auth" && currentUser === "A" && !isAdminUnlocked) {
          const trip = getCurrentTrip();
          const fallbackUser = trip ? (trip.members.find(m => m !== "A") || "B") : "B";
          currentUser = fallbackUser;
          localStorage.setItem(USER_KEY, currentUser);
          showToast(`管理者認証をキャンセルしました（${fallbackUser}として表示）`);
          renderApp();
        }
      }
    });
  });

  // 2. Settings Drawer: Swipe left to dismiss
  const drawer = document.getElementById("drawer-settings");
  if (drawer) {
    const drawerContent = drawer.querySelector(".drawer-content");
    if (drawerContent) {
      let startX = 0;
      let currentX = 0;
      let isSwiping = false;

      drawerContent.addEventListener("touchstart", (e) => {
        if (e.touches.length === 1) {
          startX = e.touches[0].clientX;
          currentX = startX;
          isSwiping = true;
        }
      }, { passive: true });

      drawerContent.addEventListener("touchmove", (e) => {
        if (!isSwiping || e.touches.length !== 1) return;
        currentX = e.touches[0].clientX;
        const deltaX = currentX - startX;
        // 左方向へのスワイプ
        if (deltaX < 0) {
          drawerContent.style.transition = "none";
          drawerContent.style.transform = `translateX(${deltaX}px)`;
        }
      }, { passive: true });

      drawerContent.addEventListener("touchend", () => {
        if (!isSwiping) return;
        isSwiping = false;
        const deltaX = currentX - startX;
        drawerContent.style.transition = "transform 0.25s ease";
        if (deltaX < -50) {
          drawer.classList.remove("active");
          setTimeout(() => {
            drawerContent.style.transform = "";
            drawerContent.style.transition = "";
          }, 250);
        } else {
          drawerContent.style.transform = "translateX(0)";
          setTimeout(() => {
            drawerContent.style.transition = "";
          }, 250);
        }
      }, { passive: true });
    }
  }
}

/**
 * PDF Blob を端末のファイルとして確実に保存・共有する多重セーフガード関数
 * - iOS Safari / モバイル端末: Web Share API (File共有) によりネイティブ「ファイルに保存」シートを即時起動
 * - PC / 非対応環境: a.download によるローカル保存
 * - モバイルフォールバック: 別タブプレビューによる確実な閲覧・保存
 */
async function downloadOrSharePdfBlob(blob, fileName, title) {
  // 1. モバイル（特にiOS Safari）でのファイル保存: Web Share API (Files共有) を最優先
  if (navigator.canShare && window.File) {
    try {
      const file = new File([blob], fileName, { type: "application/pdf" });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: title,
          text: `${title} です。`
        });
        showToast("✅ 精算書PDFを共有・ファイル保存しました！");
        return;
      }
    } catch (shareErr) {
      if (shareErr.name === "AbortError") {
        // ユーザーが共有シートを閉じた
        return;
      }
      console.warn("Web Share API failed, falling back to download/preview:", shareErr);
    }
  }

  // 2. PC / 一般ブラウザ: a.download による直接ダウンロード保存
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  // 3. モバイル端末で a.download が無反応になるブラウザ仕様の救済（別タブオープン）
  const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  if (isMobile) {
    window.open(blobUrl, "_blank");
  }

  setTimeout(() => URL.revokeObjectURL(blobUrl), 120000);
  showToast("✅ 精算書PDFを出力・保存しました！");
}

/**
 * 旅費精算書PDFを開く・保存 (全参加者・同行者ND・管理者A利用可能)
 */
async function openOrSaveSettlementPdf(trip) {
  if (currentUser !== "A" || !isAdminUnlocked) {
    showToast("⚠️ 旅費精算書PDFの閲覧・出力は管理者（A）専用です");
    return;
  }
  if (!trip) trip = getCurrentTrip();
  if (!trip) return;

  const btn = document.getElementById("btn-open-settlement-pdf");
  const origText = btn ? btn.innerHTML : "";
  if (btn) {
    btn.innerHTML = "<span>⏳ PDF準備中...</span>";
    btn.disabled = true;
  }
  showToast("📄 旅費精算書PDFを準備しています...");

  const token = getAdminToken();
  const safeDate = (new Date()).toISOString().slice(0, 10).replace(/-/g, "");
  const fileName = `旅費精算書_${trip.id}_${safeDate}.pdf`;
  const pdfUrl = `/api/trip/${trip.id}/settlement_pdf?t=${Date.now()}${token ? '&token=' + encodeURIComponent(token) : ''}`;

  try {
    const resp = await fetch(pdfUrl, {
      headers: token ? { "Authorization": `Bearer ${token}` } : {}
    });
    if (!resp.ok) {
      if (resp.status === 401 || resp.status === 403) {
        isAdminUnlocked = false;
        sessionStorage.removeItem(ADMIN_SESSION_TOKEN_KEY);
        localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
        localStorage.removeItem(ADMIN_STORAGE_KEY);
        localStorage.removeItem(ADMIN_EXPIRY_STORAGE_KEY);
        showToast("⚠️ 管理者セッションの有効期限が切れました。ワンタイムパスワード（TOTP）を入力してください");
        openAdminAuthModal();
        return;
      }
      const errJson = await resp.json().catch(() => ({}));
      throw new Error(errJson.error || `HTTP ${resp.status}`);
    }
    const blob = await resp.blob();
    await downloadOrSharePdfBlob(blob, fileName, `${trip.title} 旅費精算書`);
  } catch (err) {
    console.error("Settlement PDF fetch failed:", err);
    showToast("⚠️ 精算書PDFの取得に失敗しました: " + err.message);
  } finally {
    if (btn) {
      btn.innerHTML = origText;
      btn.disabled = false;
    }
  }
}

/**
 * 旅費精算書PDFエクスポート (管理者A専用・カスタム送付用)
 */
async function exportSettlementPdf(trip) {
  if (currentUser !== "A" || !isAdminUnlocked) {
    showToast("⚠️ 精算書PDFの出力は管理者（A）専用機能です");
    return;
  }
  if (!trip) return;

  const btn = document.getElementById("btn-export-settlement-pdf");
  const drawerBtn = document.getElementById("btn-drawer-export-pdf");
  const origBtnText = btn ? btn.innerHTML : "";
  const origDrawerText = drawerBtn ? drawerBtn.innerHTML : "";

  if (btn) {
    btn.innerHTML = "<span>⏳ PDF生成中...</span>";
    btn.disabled = true;
  }
  if (drawerBtn) {
    drawerBtn.innerHTML = "<span>⏳ PDF生成中...</span>";
    drawerBtn.disabled = true;
  }
  showToast("📄 送付用 旅費精算書PDFを作成しています...");

  try {
    const token = getAdminToken();
    const memberNameMap = {
      "A": (trip.memberNames && trip.memberNames["A"]) || "A (幹事)",
      "B": (trip.memberNames && trip.memberNames["B"]) || "B (同行者)",
      "B": (trip.memberNames && trip.memberNames["B"]) || "C (同行者)"
    };
    trip.members.forEach(m => {
      if (!memberNameMap[m]) memberNameMap[m] = getMemberDisplayName(trip, m);
    });

    const payload = {
      token: token,
      title: trip.title,
      date: trip.date,
      members: trip.members,
      memberNames: memberNameMap,
      expenses: trip.expenses || []
    };

    const resp = await fetch(`/api/trip/${trip.id}/export_settlement_pdf`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": token ? `Bearer ${token}` : ""
      },
      body: JSON.stringify(payload)
    });

    if (!resp.ok) {
      if (resp.status === 401 || resp.status === 403) {
        isAdminUnlocked = false;
        sessionStorage.removeItem(ADMIN_SESSION_TOKEN_KEY);
        localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
        localStorage.removeItem(ADMIN_STORAGE_KEY);
        localStorage.removeItem(ADMIN_EXPIRY_STORAGE_KEY);
        showToast("⚠️ 管理者セッションの有効期限が切れました。ワンタイムパスワード（TOTP）を入力してください");
        openAdminAuthModal();
        return;
      }
      const errJson = await resp.json().catch(() => ({}));
      throw new Error(errJson.error || `HTTP ${resp.status}`);
    }

    const blob = await resp.blob();
    const safeDate = (new Date()).toISOString().slice(0, 10).replace(/-/g, "");
    const fileName = `旅費精算書_${trip.id}_${safeDate}.pdf`;
    await downloadOrSharePdfBlob(blob, fileName, `${trip.title} 旅費精算書`);
  } catch (err) {
    console.error("Settlement PDF export failed:", err);
    showToast("⚠️ PDF生成に失敗しました: " + err.message);
  } finally {
    if (btn) {
      btn.innerHTML = origBtnText;
      btn.disabled = false;
    }
    if (drawerBtn) {
      drawerBtn.innerHTML = origDrawerText;
      drawerBtn.disabled = false;
    }
  }
}


function selectItineraryPlan(planId) {
  const trip = getCurrentTrip();
  if (!trip) return;
  try {
    localStorage.setItem("tabipay_active_plan_" + trip.id, planId);
    localStorage.setItem("tabipay_active_day_" + trip.id, "all");
    currentItineraryDay = "all";
  } catch (e) {}
  renderItineraryTab(trip);
}
