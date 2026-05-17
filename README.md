# 作業指示システム

製造業のタブレット端末で使用するための作業指示システム。従業員がIDを入力してログインし、ステップバイステップ形式で組立作業の手順を進め、完了・異常報告を行う。

## プロジェクト構造

```
20260517/
├── server.js                  # Express サーバー本体（ポート3000）
├── package.json               # 依存関係定義
├── routes/
│   ├── auth.js                # 認証APIルーター
│   └── instructions.js        # 作業指示APIルーター
├── data/
│   ├── employees.json         # 従業員マスタ
│   └── instructions.json      # 作業指示 + 記録データ
├── public/
│   ├── index.html             # SPA HTML（全ビュー含む）
│   ├── style.css              # スタイル定義（タブレット対応）
│   └── app.js                 # フロントエンド SPA ロジック
├── bin/
│   └── convert.js             # Markdown → JSON 変換ツール
├── templates/
│   └── instruction.md         # テンプレート例
└── docs/
    └── spec.md                # システム仕様書
```

## 使い方

### サーバー起動

```bash
npm install
npm run dev
```

ブラウザで `http://localhost:3000` にアクセス。

### 作業指示の追加（Markdown変換ツール）

構造化されたマークダウンファイルから作業指示データを生成できます。

```bash
node bin/convert.js templates/instruction.md
npm run convert templates/instruction.md
```

テンプレートは `templates/instruction.md` をコピーして、内容を書き換えて使用してください。

## テスト用従業員ID

- EMP001
- EMP002
- EMP003

## API一覧

| メソッド | パス | 説明 |
|---------|------|------|
| POST | `/api/auth/login` | ログイン認証 |
| GET | `/api/instructions` | 未完了作業指示一覧 |
| GET | `/api/instructions/:id` | 単一作業指示の詳細 |
| POST | `/api/instructions/:id/start` | 作業開始 |
| POST | `/api/instructions/:id/complete-step` | ステップ完了報告 |
| POST | `/api/instructions/:id/report-issue` | 異常報告 |
| POST | `/api/instructions/:id/finish` | 作業完了 |
