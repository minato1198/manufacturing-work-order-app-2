# 作業指示システム - システム仕様書

## 1. システム概要

製造業のタブレット端末で使用するための作業指示システム。従業員がIDを入力してログインし、ステップバイステップ形式で組立作業の手順を進め、完了・異常報告を行う。

---

## 2. システム構成

```
┌──────────────────────────────────────────┐
│           タブレット (ブラウザ)          │
│                                          │
│   ログイン画面 → ホーム → 実行画面      │
│                      → 完了画面         │
│                      → 異常報告モーダル  │
│                                          │
│        SPA (HTML/CSS/JavaScript)         │
└──────────────┬───────────────────────────┘
               │ HTTP/JSON (Fetch API)
               │
┌──────────────▼───────────────────────────┐
│   Express.js サーバー : ポート 3000      │
│                                          │
│   /api/*        ← REST API              │
│   /*            ← 静的ファイル配信       │
│                                          │
│   ルーター                                 │
│   ├── routes/auth.js                     │
│   └── routes/instructions.js             │
│                                          │
│   データ層 (JSONファイル)                │
│   ├── data/employees.json               │
│   └── data/instructions.json            │
└──────────────────────────────────────────┘
```

### 動作環境

| 要素 | 仕様 |
|------|------|
| バックエンド | Node.js + Express.js |
| フロントエンド | HTML/CSS/JavaScript (Vanilla JS) |
| データ保存 | JSONファイル（ローカルファイルストレージ） |
| サーバーポート | 3000 |
| クライアント | モダンブラウザ（タブレット対応） |

---

## 3. API仕様書

### 3.1 認証 API

#### `POST /api/auth/login`

従業員IDによるログイン認証。

**リクエスト body:**
```json
{
  "employeeId": "EMP001"
}
```

**レスポンス (200 OK):**
```json
{
  "employeeId": "EMP001",
  "name": "山田 太郎",
  "role": "operator"
}
```

**レスポンス (401 Unauthorized):**
```json
{
  "error": "従業員IDが登録されていません"
}
```

---

### 3.2 作業指示 API

#### `GET /api/instructions`

未完了（pending）の作業指示一覧を取得。

**レスポンス (200 OK):**
```json
[
  {
    "id": "INST-20260517-001",
    "title": "A型部品 - 組立ライン1",
    "product": "A型部品",
    "line": "ライン1",
    "status": "pending",
    "priority": "high",
    "createdAt": "2026-05-17T08:00:00Z",
    "steps": [ ... ]
  }
]
```

---

#### `GET /api/instructions/:id`

単一作業指示の詳細を取得。

**レスポンス (200 OK):**
```json
{
  "id": "INST-20260517-001",
  "title": "A型部品 - 組立ライン1",
  "product": "A型部品",
  "line": "ライン1",
  "status": "pending",
  "priority": "high",
  "createdAt": "2026-05-17T08:00:00Z",
  "steps": [ ... ]
}
```

**レスポンス (404 Not Found):**
```json
{
  "error": "作業指示が見つかりません"
}
```

---

#### `POST /api/instructions/:id/start`

作業を開始状態にする。

**ヘッダー:**
- `X-Employee-Id`: 従業員ID（必須）

**レスポンス (200 OK):**
```json
{
  "message": "作業を開始しました",
  "instruction": { ... }
}
```

---

#### `POST /api/instructions/:id/complete-step`

ステップの完了を報告する。

**リクエスト body:**
```json
{
  "stepNumber": 1,
  "checkResults": [
    { "text": "PART-A01 が3個ある", "passed": true },
    { "text": "PART-A02 に傷がない", "passed": true }
  ],
  "comment": ""
}
```

**ヘッダー:**
- `X-Employee-Id`: 従業員ID（必須）

**レスポンス (200 OK):**
```json
{
  "message": "ステップ完了を記録しました",
  "record": {
    "employeeId": "EMP001",
    "instructionId": "INST-20260517-001",
    "stepNumber": 1,
    "checkResults": [ ... ],
    "comment": "",
    "completedAt": "2026-05-17T07:40:53.480Z"
  }
}
```

---

#### `POST /api/instructions/:id/report-issue`

異常を報告する。

**リクエスト body:**
```json
{
  "stepNumber": 2,
  "issueType": "part-missing",
  "comment": "PART-A03が不足している"
}
```

**issueType の値:** `part-missing` | `defect` | `equipment` | `other`

**ヘッダー:**
- `X-Employee-Id`: 従業員ID（必須）

**レスポンス (200 OK):**
```json
{
  "message": "異常報告を記録しました",
  "record": {
    "employeeId": "EMP001",
    "instructionId": "INST-20260517-001",
    "stepNumber": 2,
    "type": "issue",
    "issueType": "part-missing",
    "comment": "PART-A03が不足している",
    "reportedAt": "2026-05-17T07:41:00.000Z"
  }
}
```

---

#### `POST /api/instructions/:id/finish`

作業を完了状態にする。

**ヘッダー:**
- `X-Employee-Id`: 従業員ID（必須）

**レスポンス (200 OK):**
```json
{
  "message": "作業が完了しました",
  "record": {
    "employeeId": "EMP001",
    "instructionId": "INST-20260517-001",
    "type": "completion",
    "completedAt": "2026-05-17T07:41:08.716Z"
  }
}
```

---

## 4. データ構造仕様

### 4.1 従業員マスタ (`data/employees.json`)

| フィールド | 型 | 説明 |
|-----------|-----|------|
| `id` | string | 従業員ID（例: EMP001） |
| `name` | string | 氏名 |
| `role` | string | 役割（`operator` / `supervisor`） |

### 4.2 作業指示データ (`data/instructions.json`)

**ルートの構造:**
| フィールド | 型 | 説明 |
|-----------|-----|------|
| `instructions` | array[] | 作業指示の配列 |
| `records` | array[] | 完了記録・異常報告の配列 |

**各作业指示:**
| フィールド | 型 | 説明 |
|-----------|-----|------|
| `id` | string | 作業指示ID（一意） |
| `title` | string | タイトル |
| `product` | string | 製品名 |
| `line` | string | 組立ライン名 |
| `status` | string | 状態（`pending` / `in-progress` / `completed`） |
| `priority` | string | 優先度（`high` / `medium` / `low`） |
| `createdAt` | string (ISO 8601) | 作成日時 |
| `steps` | array[] | ステップの配列 |

**各ステップ:**
| フィールド | 型 | 説明 |
|-----------|-----|------|
| `stepNumber` | integer | ステップ番号（1始まり） |
| `title` | string | タイトル |
| `description` | string | 説明文 |
| `partsList` | array[string] \| null | 必要な部材リスト（省略可） |
| `checkItems` | array[] | チェック項目の配列 |
| `requiresComment` | boolean \| undefined | コメント必須フラグ（省略時はfalse） |

**チェック項目:**
| フィールド | 型 | 説明 |
|-----------|-----|------|
| `text` | string | 項目テキスト |
| `required` | boolean | 必須かどうか |

**完了記録:**
| フィールド | 型 | 説明 |
|-----------|-----|------|
| `employeeId` | string | 従業員ID |
| `instructionId` | string | 作業指示ID |
| `stepNumber` | integer | ステップ番号 |
| `checkResults` | array[] | チェック結果の配列 |
| `comment` | string | コメント |
| `completedAt` | string (ISO 8601) | 完了日時 |

**各チェック結果:**
| フィールド | 型 | 説明 |
|-----------|-----|------|
| `text` | string | チェック項目テキスト |
| `passed` | boolean | 合格かどうか |

**異常報告記録:**
| フィールド | 型 | 説明 |
|-----------|-----|------|
| `employeeId` | string | 従業員ID |
| `instructionId` | string | 作業指示ID |
| `stepNumber` | integer | ステップ番号 |
| `type` | string | レコード種別（常に `"issue"`） |
| `issueType` | string | 異常の種類（`part-missing` / `defect` / `equipment` / `other`） |
| `comment` | string | コメント |
| `reportedAt` | string (ISO 8601) | 報告日時 |

**完了記録種別:**
| フィールド | 型 | 説明 |
|-----------|-----|------|
| `employeeId` | string | 従業員ID |
| `instructionId` | string | 作業指示ID |
| `type` | string | レコード種別（`"completion"`） |
| `completedAt` | string (ISO 8601) | 完了日時 |

---

## 5. 画面仕様

### 5.1 画面遷移図

```
┌─────────────┐
│  ログイン   │
│   画面     │
└──────┬─────┘
       │ 認証成功
       ▼
┌─────────────┐      ┌─────────────┐
│    ホーム   │◄─────│  実行画面   │
│ (作業選択)  │      │ (ステップ)  │
└──────┬─────┘      └──────┬──────┘
       │ 作業選択                │ 全ステップ完了
       │                       │ 異常報告
       ▼                       ▼
┌─────────────┐      ┌─────────────┐
│    実行画面 │      │   完了画面  │
│ (ステップ)  │      │             │
└─────────────┘      └──────┬──────┘
                            │
                            ▼
                     ホーム画面に戻る
```

### 5.2 各画面の詳細

#### 画面1: ログイン画面

- **目的**: 従業員IDによる認証
- **要素**:
  - システムタイトル
  - 従業員ID入力フィールド（テキストボックス）
  - ログインボタン
- **操作**:
  - IDを入力して「ログイン」をクリック → 認証API呼び出し
  - 認証失敗 → エラーメッセージ表示、入力を促す
  - 認証成功 → ホーム画面へ遷移
- **バリデーション**: 空欄時は送信不可

#### 画面2: ホーム画面（作業選択）

- **目的**: 未完了の作業指示一覧から対象を選択
- **要素**:
  - トップバー（タイトル、ユーザー名、ログアウトボタン）
  - 作業指示カード一覧
    - タイトル、製品名、ライン名、優先度バッジ
    - 「作業を開始する」ボタン
  - 未完了作業がない場合のメッセージ表示
- **操作**:
  - カードまたはボタンをクリック → 作業開始API呼び出し → 実行画面へ遷移
  - 「ログアウト」→ ログイン画面へ戻る

#### 画面3: 実行画面（ステップバイステップ）

- **目的**: 手順を順番通りに進めていく
- **要素**:
  - トップバー（「一覧に戻る」ボタン、作業タイトル）
  - ステップインジケーター（ドットで進行状況表示）
  - 現在ステップの内容:
    - タイトルと説明文
    - 部材リスト（必要な場合のみ）
    - チェックリスト（チェックボックス付き）
      - 必須項目には「（必須）」ラベル
    - コメント入力欄（`requiresComment: true` の場合にのみ表示）
  - ナビゲーションボタン:
    - 「前のステップ」/「一覧に戻る」（最初のステップの場合）
    - 「次へ」/「作業完了」（最後のステップの場合）
    - 「異常報告」（最後のステップに表示）
- **操作**:
  - チェックボックスを操作 → 必須項目の未チェックがある場合は次の操作をブロック
  - 「次へ」→ 次のステップへ遷移
  - 「一覧に戻る」→ ホーム画面へ戻る
  - 「異常報告」→ 異常報告モーダルを開く
  - 「作業完了」→ 完了API呼び出し → 完了画面へ遷移

#### 画面4: 完了画面

- **目的**: 作業完了の通知
- **要素**:
  - 完了メッセージ（作業タイトル付き）
  - 「ホームに戻る」ボタン
- **操作**:
  - 「ホームに戻る」→ ホーム画面へ戻る

#### 画面5: 異常報告モーダル

- **目的**: 異常の種類と備考を記録
- **要素**:
  - 種類セレクトボックス（部材不足 / 不良品発見 / 機械異常 / その他）
  - 備考テキストエリア
  - 「報告する」ボタン
  - 「キャンセル」ボタン
- **操作**:
  - 「報告する」→ 異常報告API呼び出し → モーダルを閉じて完了メッセージ表示
  - 「キャンセル」→ モーダルを閉じる

---

## 6. プロジェクト構造

```
20260517/
├── server.js                  # Express サーバー本体（ポート3000）
├── package.json               # 依存関係定義
│                               #   express, cors, body-parser
├── node_modules/              # 依存パッケージ
├── routes/
│   ├── auth.js                # 認証APIルーター
│   └── instructions.js        # 作業指示APIルーター
├── data/
│   ├── employees.json         # 従業員マスタ
│   │   └── employees[]        # { id, name, role }
│   └── instructions.json      # 作業指示 + 記録データ
│       ├── instructions[]     # { id, title, product, line, status, priority, createdAt, steps }
│       │   └── steps[]        # { stepNumber, title, description, partsList?, checkItems[], requiresComment? }
│       │       └── checkItems[]  # { text, required }
│       └── records[]          # { employeeId, instructionId, (stepNumber|type), ... }
├── public/
│   ├── index.html             # SPA HTML（全ビュー含む）
│   ├── style.css              # スタイル定義（タブレット対応）
│   └── app.js                 # フロントエンド SPA ロジック
└── docs/
    └── spec.md                # この仕様書
```

---

## 7. バリデーションルール

| ルール | 詳細 |
|--------|------|
| 必須チェック項目 | `required: true` の項目に未チェックがある場合、「次へ」をブロック |
| コメント必須ステップ | `requiresComment: true` のステップでコメント空欄時は「次へ」をブロック |
| ログイン認証 | 登録済みemployeeIdのみ許可、不一致の場合は401エラー |
| XSS対策 | フロントエンドで`escapeHtml()`によりHTMLエスケープ処理済み |
| 異常報告 | `issueType`は選択必須、空欄時は送信ブロック |

---

## 8. スタートアップ手順

```bash
# パッケージインストール
npm install

# サーバー起動
npm run dev

# アクセス
# http://localhost:3000
```

**テスト用従業員ID:** EMP001 / EMP002 / EMP003
