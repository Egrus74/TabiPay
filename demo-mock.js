/**
 * TabiPay Demo Mode - Fully Fictional Mock API & Sample Data Layer
 * All places, stations, trains, shops, and expenses are 100% fictional.
 */
(function () {
  "use strict";

  const DEMO_STORAGE_PREFIX = "tabipay_demo_v3_";

  const DEMO_DETAILS = {
    demo_kaede: {
      id: "demo_kaede",
      title: "楓山・清流 1泊2日モデル旅",
      date: "2026/12/05 - 12/06",
      members: ["A", "B", "C"],
      memberNames: {
        A: "A (幹事)",
        B: "B (会計)",
        C: "C (写真)"
      },
      bookingSummary: [
        {
          icon: "🚆",
          label: "往路特急 (サンプル)",
          value: "A駅 08:30 → 楓山駅 10:45 / 特急A-101号 (予約番号: DEMO-101)"
        },
        {
          icon: "🏨",
          label: "宿泊 (サンプル)",
          value: "楓山もみじ旅館 (1泊2食付・チェックイン 15:30)"
        },
        {
          icon: "🚆",
          label: "復路特急 (サンプル)",
          value: "楓山駅 18:15 → A駅 20:30 / 特急A-204号 (予約番号: DEMO-204)"
        }
      ],
      cyclingStrategy: {
        title: "レンタサイクルの活用（混雑回避）",
        summary: "楓山〜翠竹エリアはCバスの待ち時間が長くなりやすいため、駅前のレンタサイクルで機動力を確保するモデルプランです。"
      },
      luggageStrategy: {
        title: "コインロッカー・手荷物配送",
        summary: "楓山駅到着後、中央改札付近のロッカーまたは宿への当日配送サービスを利用して手ぶらで観光します。"
      },
      memo: "【デモメモ】\n・1泊2日のトータル予算モデル（¥50,000）のサンプルデータです。\n・食費やカフェ代で「2人だけ参加」の場合はカスタム配分で登録できます。",
      itinerary: {
        packingAndClothing: {
          summary: "12月の楓山エリアは朝晩が冷え込むため、暖かいコート＋歩きやすいスニーカー推奨。",
          essentialItems: [
            "モバイルバッテリー・充電ケーブル",
            "交通系ICカード（チャージ済み）",
            "折りたたみ傘",
            "薄手のカーディガン・ジャケット"
          ]
        },
        days: [
          {
            dayKey: "1",
            day: 1,
            dayLabel: "Day 1",
            date: "2026/12/05",
            title: "楓山・翠竹エリア満喫",
            events: [
              {
                time: "10:45",
                title: "楓山駅 到着・ロッカー預け",
                category: "transit",
                desc: "特急A-101号で到着後、手荷物を預けてB線で清流エリアへ移動。"
              },
              {
                time: "11:45",
                title: "お食事処・清流庵でランチ",
                category: "food",
                desc: "川沿いの和食店でランチ（Aがレンタサイクル代と合わせて立替）。"
              },
              {
                time: "13:15",
                title: "清流橋・翠竹の小道 散策",
                category: "spot",
                desc: "レンタサイクルで翠竹エリアを効率よく巡回。"
              },
              {
                time: "15:30",
                title: "楓山もみじ旅館 チェックイン",
                category: "hotel",
                desc: "温泉でゆっくり休憩後、18:30から夕食。"
              }
            ]
          },
          {
            dayKey: "2",
            day: 2,
            dayLabel: "Day 2",
            date: "2026/12/06",
            title: "古社・茶屋通り巡り",
            events: [
              {
                time: "09:00",
                title: "チェックアウト・B線で古社へ",
                category: "transit",
                desc: "混雑前の午前中に古社・千本参道を散策。"
              },
              {
                time: "12:00",
                title: "茶屋通りへ移動・昼食",
                category: "food",
                desc: "Cバスで茶屋通りエリアへ移動して昼食。"
              },
              {
                time: "14:00",
                title: "甘味処・茶屋通りで抹茶スイーツ",
                category: "food",
                desc: "希望メンバー（A・C）で甘味休憩。"
              },
              {
                time: "16:30",
                title: "楓山駅でお土産購入・解散",
                category: "spot",
                desc: "TabiPayで最終精算額を確認し、特急A-204号で帰路へ。"
              }
            ]
          }
        ]
      },
      spots: [
        { name: "楓山駅", x: 180, y: 180, day: 1, category: "transit", desc: "集合・解散拠点（特急A発着）" },
        { name: "清流橋（楓山エリア）", x: 340, y: 310, day: 1, category: "spot", desc: "ランチ・レンタサイクル拠点" },
        { name: "翠竹の小道", x: 460, y: 420, day: 1, category: "spot", desc: "午後散策スポット" },
        { name: "楓山もみじ旅館", x: 610, y: 340, day: 1, category: "hotel", desc: "Day 1 宿泊先" },
        { name: "古社・千本参道", x: 740, y: 220, day: 2, category: "spot", desc: "Day 2 午前スポット" },
        { name: "甘味処・茶屋通り", x: 520, y: 140, day: 2, category: "food", desc: "Day 2 ランチ＆カフェ" }
      ],
      souvenirs: {
        kaede: [
          {
            category: "定番和菓子・スイーツ",
            items: [
              { name: "楓山銘菓・翠もち", desc: "楓山駅コンコースで購入できる架空の定番土産", area: "楓山駅", region: "kaede", genre: "sweets" },
              { name: "茶葉フィナンシェ", desc: "日持ちしやすく友人・職場向けにも最適", area: "茶屋通り", region: "chaya", genre: "sweets" }
            ]
          }
        ]
      },
      links: [
        { title: "楓山エリア観光ガイド（サンプル）", url: "#demo-guide" }
      ]
    },
    demo_shiomi: {
      id: "demo_shiomi",
      title: "汐見ヶ浜 日帰り温泉トリップ",
      date: "2026/11/08",
      members: ["A", "B"],
      memberNames: {
        A: "A (幹事)",
        B: "B (同行)"
      },
      bookingSummary: [
        {
          icon: "🚃",
          label: "往路特急 (サンプル)",
          value: "A駅 09:00 → 汐見駅 10:25 / 特急C-301号"
        }
      ],
      memo: "【デモメモ】2人旅・日帰りモデルのサンプルデータです。",
      itinerary: {
        packingAndClothing: {
          summary: "海辺は風があるため、防風性のある羽織もの推奨。",
          essentialItems: [
            "モバイルバッテリー",
            "交通系ICカード"
          ]
        },
        days: [
          {
            dayKey: "1",
            day: 1,
            dayLabel: "Day 1",
            date: "2026/11/08",
            title: "汐見ヶ浜のんびりコース",
            events: [
              { time: "10:25", title: "汐見駅 到着", category: "transit", desc: "D線に乗り換えて海辺エリアへ。" },
              { time: "12:30", title: "海辺の展望カフェでランチ", category: "food", desc: "海を眺めながら昼食。" },
              { time: "15:00", title: "汐見の湯でリラックス", category: "hotel", desc: "タオルレンタル込みで手ぶら入浴。" },
              { time: "18:00", title: "汐見駅から帰路へ", category: "transit", desc: "駅周辺でお土産を買って解散。" }
            ]
          }
        ]
      },
      spots: [
        { name: "汐見駅", x: 220, y: 260, day: 1, category: "transit", desc: "玄関口（特急C発着）" },
        { name: "海辺の展望カフェ", x: 520, y: 180, day: 1, category: "food", desc: "ランチ・展望スポット" },
        { name: "汐見の湯", x: 760, y: 310, day: 1, category: "hotel", desc: "日帰り温泉" }
      ],
      souvenirs: {},
      links: []
    }
  };

  const INITIAL_EXPENSES = {
    demo_kaede: [
      {
        id: "exp_demo_1",
        tripId: "demo_kaede",
        title: "特急A 往復チケット (3名分)",
        amount: 27000,
        payer: "A",
        splitType: "all",
        targetMembers: ["A", "B", "C"],
        category: "transit",
        date: "2026-12-05",
        memo: "サンプルデータ: Aがまとめて立替"
      },
      {
        id: "exp_demo_2",
        tripId: "demo_kaede",
        title: "楓山もみじ旅館 (宿泊・夕食)",
        amount: 15000,
        payer: "B",
        splitType: "all",
        targetMembers: ["A", "B", "C"],
        category: "hotel",
        date: "2026-12-05",
        memo: "3名均等割り"
      },
      {
        id: "exp_demo_3",
        tripId: "demo_kaede",
        title: "お食事処・清流庵ランチ ＆ レンタサイクル",
        amount: 6000,
        payer: "A",
        splitType: "all",
        targetMembers: ["A", "B", "C"],
        category: "food",
        date: "2026-12-05",
        memo: ""
      },
      {
        id: "exp_demo_4",
        tripId: "demo_kaede",
        title: "甘味処・茶屋通り スイーツ (A・Cのみ)",
        amount: 2000,
        payer: "C",
        splitType: "custom_amounts",
        customShares: { A: 1000, B: 0, C: 1000 },
        targetMembers: ["A", "C"],
        category: "food",
        date: "2026-12-06",
        memo: "参加メンバーのみ精算する例"
      }
    ],
    demo_shiomi: [
      {
        id: "exp_demo_s1",
        tripId: "demo_shiomi",
        title: "特急C 往復チケット (2名分)",
        amount: 8000,
        payer: "A",
        splitType: "all",
        targetMembers: ["A", "B"],
        category: "transit",
        date: "2026-11-08",
        memo: ""
      },
      {
        id: "exp_demo_s2",
        tripId: "demo_shiomi",
        title: "海辺の展望カフェ ランチ",
        amount: 4000,
        payer: "B",
        splitType: "all",
        targetMembers: ["A", "B"],
        category: "food",
        date: "2026-11-08",
        memo: ""
      }
    ]
  };

  function seedDemoAuthIfNeeded() {
    try {
      if (!localStorage.getItem("tabipay_demo_initialized_v3")) {
        localStorage.setItem("tabipay_active_trip_id_v3", "demo_kaede");
        localStorage.setItem("tabipay_current_user_v3", "A");
        localStorage.setItem("tabipay_admin_unlocked_v3", "true");
        localStorage.setItem("tabipay_admin_token_v3", "demo_admin_token");
        localStorage.setItem("tabipay_guest_auth_demo_kaede", "demo_pass");
        localStorage.setItem("tabipay_guest_auth_demo_shiomi", "demo_pass");
        localStorage.setItem("tabipay_guest_token_demo_kaede", "demo_guest_token");
        localStorage.setItem("tabipay_guest_token_demo_shiomi", "demo_guest_token");
        localStorage.setItem(DEMO_STORAGE_PREFIX + "expenses_demo_kaede", JSON.stringify(INITIAL_EXPENSES.demo_kaede));
        localStorage.setItem(DEMO_STORAGE_PREFIX + "expenses_demo_shiomi", JSON.stringify(INITIAL_EXPENSES.demo_shiomi));
        localStorage.setItem("tabipay_demo_initialized_v3", "true");
      }
    } catch (e) {
      console.warn("Demo seed error:", e);
    }
  }

  seedDemoAuthIfNeeded();

  window.TABIPAY_DEMO_MODE = true;
  window.TABIPAY_DEMO_DETAILS = DEMO_DETAILS;

  window.resetTabiPayDemo = function () {
    try {
      const keys = Object.keys(localStorage);
      keys.forEach((k) => {
        if (k.startsWith("tabipay_")) {
          localStorage.removeItem(k);
        }
      });
    } catch (e) {}
    seedDemoAuthIfNeeded();
    location.reload();
  };

  function getStoredExpenses(tripId) {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_PREFIX + "expenses_" + tripId);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return JSON.parse(JSON.stringify(INITIAL_EXPENSES[tripId] || []));
  }

  function saveStoredExpenses(tripId, list) {
    try {
      localStorage.setItem(DEMO_STORAGE_PREFIX + "expenses_" + tripId, JSON.stringify(list));
    } catch (e) {}
  }

  function jsonResponse(payload, status = 200) {
    return Promise.resolve(
      new Response(JSON.stringify(payload), {
        status,
        headers: { "Content-Type": "application/json" }
      })
    );
  }

  const origFetch = window.fetch ? window.fetch.bind(window) : null;

  window.fetch = function (input, init) {
    const urlStr = typeof input === "string" ? input : (input && input.url) || "";
    const path = urlStr.replace(/^https?:\/\/[^/]+/, "").split("?")[0];
    const method = ((init && init.method) || "GET").toUpperCase();

    if (path === "/health" || path === "/api/health") {
      return jsonResponse({ ok: true, mode: "demo" });
    }

    if (path === "/api/verify_passcode" || path === "/api/verify_totp" || path === "/api/verify_ticket" || path === "/api/admin/unlock_passcode") {
      return jsonResponse({ success: true, authorized: true, token: "demo_token", isAdmin: true });
    }

    if (path === "/api/admin/info") {
      return jsonResponse({ success: true, isAdmin: true, mode: "demo" });
    }

    const tripMatch = path.match(/^\/api\/trip\/([^/]+)\/([^/]+)$/);
    if (tripMatch) {
      const tripId = tripMatch[1];
      const action = tripMatch[2];
      const details = DEMO_DETAILS[tripId] || DEMO_DETAILS.demo_kaede;

      if (action === "status") {
        return jsonResponse({ accessible: true, status: "active", tripId });
      }
      if (action === "details") {
        return jsonResponse({ success: true, tripId, isAdmin: true, details });
      }
      if (action === "expenses") {
        const expenses = getStoredExpenses(tripId);
        return jsonResponse({ success: true, tripId, expenses, count: expenses.length });
      }
      if (action === "sync_expenses" && method === "POST") {
        try {
          const body = init && init.body ? JSON.parse(init.body) : {};
          const incoming = Array.isArray(body.expenses) ? body.expenses : [];
          const deletedIds = new Set(Array.isArray(body.deletedIds) ? body.deletedIds : []);
          const existing = getStoredExpenses(tripId);
          const mergedMap = new Map();
          existing.forEach((item) => {
            if (item && item.id && !deletedIds.has(item.id)) {
              mergedMap.set(item.id, item);
            }
          });
          incoming.forEach((item) => {
            if (item && item.id && !deletedIds.has(item.id)) {
              mergedMap.set(item.id, item);
            }
          });
          const merged = Array.from(mergedMap.values());
          saveStoredExpenses(tripId, merged);
          return jsonResponse({ success: true, tripId, expenses: merged, count: merged.length });
        } catch (e) {
          return jsonResponse({ success: false, error: "Invalid payload" }, 400);
        }
      }
      if (action === "delete_expense" && method === "POST") {
        try {
          const body = init && init.body ? JSON.parse(init.body) : {};
          const delId = body.expenseId || body.id;
          const next = getStoredExpenses(tripId).filter((item) => item.id !== delId);
          saveStoredExpenses(tripId, next);
          return jsonResponse({ success: true, tripId, deletedId: delId });
        } catch (e) {
          return jsonResponse({ success: false, error: "Delete failed" }, 400);
        }
      }
      if (action === "create_ticket") {
        const shareUrl = `${location.origin}${location.pathname}?trip=${encodeURIComponent(tripId)}&user=B&ticket=demo_ticket`;
        return jsonResponse({ success: true, ticket: "demo_ticket", url: shareUrl });
      }
      if (action === "settlement_pdf" || action === "export_settlement_pdf") {
        return jsonResponse({ success: false, demoNotice: "デモ版ではブラウザの印刷機能（Ctrl+P / Cmd+P）をご利用ください。" }, 200);
      }
    }

    if (origFetch) {
      return origFetch(input, init);
    }
    return Promise.reject(new Error("Offline/No fetch available"));
  };
})();
