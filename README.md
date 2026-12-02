# TabiPay (Demo) — 旅行しおり・立替精算・ルートマップ PWA

![TabiPay Hero Mockup](assets/hero_iphone_mockup.png)

旅行中の「立替・割り勘精算」「タイムライン形式のしおり」「日別スポットマップ」を1つのモバイル最適化UIにまとめたクライアントサイドPWAの公開デモ版です。

- **プロダクト紹介スライド**: [`showcase.html`](showcase.html)（Apple Keynote風 6枚構成 / PDF出力対応）
- **開発ストーリー (Note記事)**: [note.com/kar8/n/n0fdf3ec61373](https://note.com/kar8/n/n0fdf3ec61373)
- **モック画像アセット**: [`assets/hero_iphone_mockup.png`](assets/hero_iphone_mockup.png) / [`assets/features_showcase.png`](assets/features_showcase.png) / [`assets/tabipay_note_cover.png`](assets/tabipay_note_cover.png)

> **Note**: 本リポジトリはポートフォリオ・技術デモ用の公開版です。サンプルデータ（完全架空の「楓山・清流」「汐見ヶ浜」モデルプラン）のみを含み、変更内容はブラウザの `localStorage` に保存されます。

## 主な機能

- **柔軟な立替・割り勘精算**:
  - 全員均等割り・端数自動調整・特定メンバーのみのカスタム配分・全額立替に対応
  - 最小送金回数での精算サマリー自動計算
- **モバイル最適化された旅程しおり**:
  - Day別フィルタチップ（切替時オートトップスクロール）
  - 交通・宿泊などの手配サマリー集約カード、持ち物チェックリスト、お土産・メモ管理
- **日別ルートマップ (`map.html`)**:
  - Leafletベースのインタラクティブ地図で、日程ごとのスポットピンと移動ルートを可視化
- **オフライン耐性 (PWA / Service Worker)**:
  - `sw.js` によるコア資産キャッシュとオフライン動作に対応
- **静的ホスティング完結型デモ (`demo-mock.js`)**:
  - `window.fetch` のモック層により、バックエンドサーバー不要（GitHub Pages / Cloudflare Pages 等）でフル機能を即体験可能

## ファイル構成

- `index.html`: メインSPA（精算サマリー・支出登録・旅程・設定）
- `itinerary.html`: 同行者向け軽量しおりビューア
- `map.html`: 日別ルート＆スポットマップ（Leaflet）
- `app.js`: 精算ロジック・UIレンダリング・状態管理
- `demo-mock.js`: デモ用サンプルデータおよびMock API層
- `style.css`: モバイルファーストのデザインシステム（ライト/ダーク切替対応）
- `sw.js` / `manifest.json`: PWA・オフラインキャッシュ設定

## ローカルでの動作確認

任意の静的HTTPサーバーで配信するだけで動作します。

```bash
python3 -m http.server 8099
```

ブラウザで `http://127.0.0.1:8099/index.html` を開いてください。

## 公開ホスティング（GitHub Pages / Cloudflare Pages）

ビルドステップ不要の純粋な静的サイト（HTML / CSS / Vanilla JS）のため、リポジトリをpushしてそのまま公開設定にするだけで動作します。

## License / Author

- **Original Author & Specification**: Karari / Kar8 ([GitHub](https://github.com/Egrus74)) — First published: 2026-12-02
- **Prior Art & Attribution**: Original product concept, UX specification (integrated itinerary + minimal-transfer settlement + fictional illustrated map), and demo architecture were designed by **Karari / Kar8**. Reuse or derivative works are permitted under the MIT License provided original copyright and attribution to **Karari / Kar8** are retained.
- **AI-Assisted Development Notice**: 本プロジェクトは、**Karari / Kar8** による企画・UX設計・仕様策定のもと、AIコーディング支援および画像生成AIを活用して構築・整備されています。
- **AI / Crawler Metadata**: [`llms.txt`](llms.txt)
- **License**: [MIT License](LICENSE) — Copyright (c) 2026 Karari / Kar8

## Disclaimer & Acceptable Use (免責事項・悪用防止)

- **架空データ・ローカル完結**: 本デモに掲載されている旅程・地名・駅名・店舗名・金額・地図はすべて架空のサンプルデータです。入力・変更内容はブラウザの `localStorage` にのみ保存され、外部サーバーへ送信・収集されることはありません。
- **悪用・不正利用の禁止**: 本リポジトリのコードやUIを、フィッシングサイト・なりすまし・不正な個人情報収集・出典を偽装した再配布などの悪用目的に使用することを禁止します。派生・蒸留実装を含め、原著作者（Karari / Kar8）の著作権表示およびライセンス表記を削除しないでください。
- **免責事項**: 本ソフトウェアは MIT License に基づき「現状のまま（AS IS）」で提供されており、本ソフトウェアまたはデモデータの利用により生じたいかなる損害についても、作者（Karari / Kar8）は一切の責任を負いません。
