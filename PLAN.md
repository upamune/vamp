# `vamp` 設計・実装計画書（実験プロジェクト）

**100% Blood言語 × Blood組み込みSQLite (`bsqlite` / `sql.sqlite`) × CEL ルーティング（APIキー＋主要サブスクリプション） × 最新MCP Streamable HTTP (`2026-07-28` / `2025-11-25`)** による、個人用・超軽量・高パフォーマンス LLM ゲートウェイ（Linux AMD64 専用）の設計・実装計画です。

---

## 開発方針

本体、テスト、形式検証、ベンチマークはすべてBloodで記述する。公式の純Bloodパッケージを使い、ネイティブ本体ではFFIを有効にしない。LeanとQuintは参考用のスキルだけを置き、ビルド・検証には導入しない。スキルに同梱された補助ツールは製品の依存に含めない。

- **形式検証**　[公式の `pkg/verify`](https://github.com/anomalyco/blood/tree/v0.0.26/pkg/verify) をテスト専用依存にする。有限モデルから本体の純粋関数を呼び、状態・遷移の範囲を記録する。全探索の合格条件は `Proved`。探索打ち切りやサンプリングは区別し、ガードを外した変異で意図した反例が出ることも確かめる。
- **PBT**　`std.Tape` と `blood test --fuzz` で課金、予算境界、モデル変換、分割されたSSE入力を検査する。失敗時は最小化した入力を回帰テストに残す。通常テストとリリースビルドのテストも別に実行する。
- **性能**　`blood bench` でルーティング・予算予約・SSE中継を個別に測る。課金判定と予約計算はヒープ確保・バッファコピーともに0を目標とする。Linux AMD64の同一環境で、入力・並列度を揃えて中央値、p95、ピークRSSを比較する。ゲートウェイ全体では初回トークンまでの追加遅延と転送速度も測る。
- **実験範囲**　[純BloodのTLS](https://github.com/anomalyco/blood/tree/v0.0.26/pkg/tls) と [`std.crypto`](https://github.com/anomalyco/blood/blob/v0.0.26/pkg/README.md) は未監査。ローカル実験に限定し、テストではモック上流とダミー認証情報を使う。証明書・ホスト名・有効期限の検証に失敗したら接続を中止する。

## 1. コンセプトとスコープ

### 目指す体験
1. **1つのエンドポイントで全モデル利用**: Claude Code / Codex / T3 Code / Cursor / Amp / 各種SDK を `http://127.0.0.1:8787` に向けるだけで、登録済みの全プロバイダー・全アカウントのモデルを透過的に利用可能。
2. **APIキー中心 ＋ ChatGPT / Claude / Gemini サブスクリプション対応**:
   - メイン軸は各社 **APIキー**（Anthropic / OpenAI / Gemini AI Studio / OpenRouter / Custom URL 等、同一プロバイダーの複数アカウント登録可）。
   - さらに **Amp / T3 Code / Magpie / CLIProxyAPI** の手法を取り入れ、**ChatGPT (Codex) / Claude / Gemini のサブスクリプションアカウント**も複数登録してAPIキーと統一的にルーティング・フェイルオーバー可能にする。
3. **CEL ルーティング**　接続ごとに 1 つの CEL 式でリクエストの許可と上流モデル ID を決める。優先度順の経路と除外理由を確認できる。
4. **実績ある標準フォールバック＆アカウント選択ロジック**: **Amp（優先順位・Sticky・定額保護）＋ LiteLLM Router（`allowed_fails` / `cooldown_time` / 429即時クールダウン）＋ Magpie（`order` / `smart` / `least-used`）** の組み合わせを採用。
5. **最新仕様準拠の組み込み Streamable HTTP MCP サーバー**: ゲートウェイ自身の `POST /mcp` が **MCP `2026-07-28`（Modern ステートレス）および `2025-11-25`（現行クライアント互換）の Streamable HTTP** を実装し、AIエージェント自身がアカウント登録・設定・疎通確認・Usage分析を完結可能。

### 管理 Web UI（ユーザー承認済みの追加範囲）

- `vamp serve` の `/admin/` と `/admin/api/ui/*` はループバック専用で、管理者認証を必須とする。`/v1/*` の推論用認証と `/mcp` の管理用認証は独立して維持する。
- [blood-web の pkg/web](https://github.com/anomalyco/blood-web/tree/0b4820770c07a131d49128dc3cd8c3894ae253cb/pkg/web) の Tier 2 を使う。`ui/` の同じビューから `web.page_bytes` と `View.mount` で HTML を生成し、ブラウザーで WASM が引き継ぐ。`ui-wasm/` だけが `bw_call` のエクスポートを宣言する。JS は同じコミットの公式配布物だけを使う。
- UI の全経路で Host と、指定があれば Origin を検査する。操作は JSON の POST に限定し、`X-Vamp-UI: 1` がない場合や、別のサイトや同じサイト内の別オリジンからの fetch を拒否する。同じマシンのプロセスには管理権限があるため、共有環境や転送経由では使わない。
- 認証情報は登録済みの ID で選ぶ。接続、経路、使用量、上限、疎通確認、CLI 取り込み、購読ログインは MCP と同じ処理を使う。監査ログの操作元は `ui`。会話本文は取得・保存しない。

### 個人用だからこそ切るもの（Non-Goals）
- マルチテナント RBAC / SSO・SCIM / 組織課金
- Stdio MCP モード（Streamable HTTP `POST /mcp` に一本化）
- Kubernetes CRD / Envoy `ext_proc` / Redis・PostgreSQL 等の外部ミドルウェア
- セマンティックキャッシュ（埋め込み・ベクトルDB）・ONNX分類器・Presidio NER・LLM-as-a-Judge
- macOS / Windows / ARM64 対応（**Linux x86_64 専用**）
- 動的コード評価（`eval` 相当 — CVE-2026-40217 クラスの構造的排除）

---

## 2. 技術スタックと全体アーキテクチャ

### 採用技術（100% Pure Blood + 公式パッケージ）
| レイヤー | 採用技術 | 選定理由 |
| :--- | :--- | :--- |
| 本体言語 | **Blood** (`anomalyco/blood` v0.0.26+) | GCなし・ライフタイム注釈なしのネイティブLinux AMD64バイナリ。`needs` エフェクトで純粋コアとI/Oをコンパイル時分離。Property-based test と `verify` モデル検査を標準搭載。 |
| 組み込みDB | **Blood組み込み SQLite** (`pkg/sql` + `pkg/sql/sqlite` / `pkg/bsqlite`) | Blood製ネイティブSQLite。WAL＋並行WALリーダー・プール＋FIFOライタ調停＋`StmtCache.Lru`＋`sql.migrate`＋`sql"..."` パラメータ化クエリを単一言語・ゼロFFIで完結。 |
| HTTP / SSE | Blood公式 `pkg/http` | HTTP/1.1・HTTP/2、境界付き増分 `http.SseParser`（UTF-8・行上限安全）、`http.sse_writer` を標準搭載。 |
| 上流TLS | Blood公式 `pkg/tls` | 純BloodのTLS 1.3とX.509検証を使用。平文への自動降格は禁止。 |
| MCPサーバー | Blood公式 `pkg/mcp` | `2026-07-28`（Modern 世代）と `2025-11-25` / `2025-06-18`（Handshake 世代）のデュアル仕様を標準サポート。これに `2026-07-28` 準拠の Streamable HTTP トランスポート層（ヘッダ検証・SSE進捗・Origin検査）を載せる。 |
| 暗号化 | Blood `std.crypto` + `std.Redacted` | 保存APIキー・OAuthリフレッシュトークンの AES-256-GCM 暗号化、定数時間比較、メモリ自動ゼロ化。 |

### システム構成図（Data Plane / Control Plane 分離）

```mermaid
flowchart LR
    subgraph Clients["クライアント / AIエージェント"]
        C1["Claude Code / Codex / T3 Code / Amp / SDK"]
        C2["AI Agent (MCP Streamable HTTP Client)"]
    end

    subgraph DataPlane["Data Plane (Blood HTTP Reactor - ホットパス)"]
        IN["Ingress + Allowlist検証\n/v1/chat/completions\n/v1/responses\n/v1/messages\n/v1beta/models/..."]
        SNAP["インメモリ設定スナップショット\n(Connections / CEL rules / Cooldown状態)"]
        CORE["Pure Core (I/Oなし)\nCEL ルーティング / LiteLLMクールダウン\nMagpie選択モード / プロトコル変換"]
        OUT["Upstream Adapter (tls TLS 1.3)\nAPI Key / OAuth Refresh / CLI Bridge"]
    end

    subgraph ControlPlane["Control Plane (非同期 / 管理経路)"]
        MCP["組み込み MCP サーバー (POST /mcp)\nStreamable HTTP 2026-07-28 & 2025-11-25"]
        CLI["vamp CLI\nserve / login / import / status / usage / graph"]
        FLUSH["非同期Usageバッチライター\n(Channel -> sql.batch / tx)"]
    end

    subgraph Store["Persistence (Blood組み込み bsqlite / sql.sqlite)"]
        DB["sql.sqlite.Open (WAL + Reader Pool)\nconnections / oauth_tokens\nusage_events / account_state / audit_log"]
        VAULT["Master Key (env / 0600 keyfile)\nAES-256-GCM (Fail-Closed)"]
    end

    subgraph Upstreams["上流プロバイダー (APIキー + サブスク複数アカウント)"]
        U1["API Key群\nAnthropic / OpenAI / Gemini / OpenRouter / Custom"]
        U2["ChatGPT Sub (Codex OAuth)\nAccount A / B"]
        U3["Claude Sub (OAuth / Local CLI Bridge)\nAccount A / B"]
        U4["Gemini Sub (AI Credits Key / Code Assist OAuth)\nAccount A / B"]
    end

    C1 --> IN
    IN --> CORE
    SNAP -.-> CORE
    CORE --> OUT
    OUT --> U1
    OUT --> U2
    OUT --> U3
    OUT --> U4
    OUT -. "usage / ratelimitヘッダ通知" .-> FLUSH

    C2 --> MCP
    MCP --> DB
    CLI --> DB
    MCP -. "設定変更 -> アトミックReload" .-> SNAP
    FLUSH --> DB
    VAULT -.-> DB
```

---

## 3. プロバイダー認証設計（APIキー中心 ＋ サブスクリプション対応）

すべてのアカウントを統一的な `Connection` として扱い、認証・転送方式をプラガブルな `AuthBackend` として分離します。

### 3.1 APIキー系（ファーストクラス・コア）
| 種別 | ワイヤー形式 | 複数アカウント | 備考 |
| :--- | :--- | :--- | :--- |
| `anthropic` | `anthropic-messages` (`/v1/messages`) | 何個でも可 | Prompt Caching・Extended Thinking・Tool Use をゼロロス透過 |
| `openai` | `openai-responses` / `openai-chat` | 何個でも可 | Codex（Responses API）と従来 Chat Completions 両対応 |
| `google` | `google-genai` (`/v1beta/models/...`) | 何個でも可 | **Google AI Pro / Ultra の月次 Gemini API クレジット付きキー**（Amp推奨方式）もそのままネイティブ動作 |
| `openrouter` / `groq` / `deepseek` / `xai` / `custom` | 4形式から選択 | 何個でも可 | ローカル Ollama / vLLM 等も `allow_private_host: true` で登録可 |

### 3.2 サブスクリプション系（Amp / T3 Code / Magpie / CLIProxyAPI 方式）
サブスクリプションは各社仕様差があるため、**実績ある認証インポート＆OAuth・ブリッジ方式**を組み込みます。すべてのトークンは `bsqlite` 内に AES-256-GCM で暗号化保存し、単一フライト（`std.sync.SingleFlight`）で安全に自動リフレッシュします。

| サブスクリプション | 認証・登録手段（複数アカウント対応） | 転送バックエンド＆残枠把握 |
| :--- | :--- | :--- |
| **ChatGPT (Plus / Pro / Codex)** | ① `vamp login codex`（PKCE / Device Code OAuth）<br>② 既存の `~/.codex/auth.json` インポート（T3 Code / Magpie / CLIProxyAPI 互換） | `chatgpt.com/backend-api/codex/responses`（Responses API 形式）へ転送。トークン自動リフレッシュ＋利用上限ウィンドウ（5時間窓・週次窓）とリセット時刻を捕捉して `smart` ルーティングへ反映。 |
| **Claude (Pro / Max)** | ① `claude-oauth`: `claude setup-token` または `~/.claude/.credentials.json` インポート（Amp 互換）<br>② `claude-cli`（**T3 Code / Magpie 方式**）: ローカル公式 `claude` CLI バイナリをアカウント別 `CLAUDE_CONFIG_DIR` で駆動する安全ブリッジ（Anthropic の直接OAuth制限変更にも耐性あり） | `claude-oauth` は Anthropic Messages API へ直接転送し `anthropic-ratelimit-*` ヘッダから5時間/週次残枠を収集。`claude-cli` は公式バイナリ経由で実行し、ゲートウェイの統一インターフェース（SSE/Tool対応）へ正規化。 |
| **Gemini (Google AI Pro / Ultra / Code Assist)** | ① **Google AI Pro/Ultra 月次 API クレジット付き API キー**（最も安定・画像生成も対応・Amp推奨）<br>② `gemini-oauth`: `vamp login gemini`（OAuth PKCE）または `~/.gemini/oauth_creds.json` インポート（CLIProxyAPI / Gemini CLI / Code Assist 互換） | ①は通常の `google-genai` として高速転送。②は Google Cloud Code Assist / Gemini CLI サブスクリプションエンドポイントへ自動リフレッシュ付きで転送し、429 / クォータリセットをアカウント単位で追跡。 |

> [!NOTE]
> サブスクリプションの OAuth フロー（ブラウザ起動や Device Code 承認）は CLI（`vamp login ...` / `vamp import ...`）で初回登録するか、MCP ツール（`start_subscription_login` が認証URL/Device Codeを返しユーザーがブラウザ承認 → `complete_subscription_login` で完了）からも完結できるようにします。

---

## 4. CEL ルーティング & 有名ゲートウェイ標準のフォールバックロジック

### 4.1 接続ごとの CEL 式

SQLite と管理 API で `routing_rule` に式を 1 つ保存する。[upamune/cel-blood](https://github.com/upamune/cel-blood/tree/57be04e7a724234417bb0a12b63dce83fa66bc3d) と依存先の `regex` は純 Blood で、どちらも `caps: []`。保存時に型検査し、スナップショットの構築時にコンパイルした式を再利用する。

- 文字列変数は正規化済みの `model`、最初のスラッシュで分けた `provider` と `model_name`、クライアント側の `protocol`、会話 ID の `thread`（未指定なら空）。入力見積もりの `input_tokens` と出力上限の `max_output_tokens` は整数、`stream` は真偽値。
- 例として `provider == "anthropic" && input_tokens <= 100000` は入力が 10 万トークン以下の Anthropic モデルを許可する。`model == "moonshotai/kimi-k3" ? "kimi-k3-turbo" : ""` は一致したモデルの上流 ID を変える。
- `true` は通常の上流 ID を使う。文字列と `optional(string)` は有効なモデル ID のときだけ変換を許す。`dyn` も評価時に同じ判定を行う。その他の静的な型は登録時に拒否する。
- 式は 4,096 バイトまで。評価コストは 2,000、深さは 32、内包表記の反復は 64 回までとし、上限超過、エラー、未知値、空文字列、`optional.none()`、不正な ID はその接続を除外する。
- モデル名は登録した別名の完全一致、組み込みカタログ、直接指定の `provider/model` の順で解決する。別名は前後に空白のない印字可能 ASCII 1〜256 バイト、最大 1,024 件。スナップショットの `std.SecureMap` で一度だけ引き、CEL、Sticky、クールダウン、使用量には正規 ID を使う。
- `vamp alias`、MCP、管理画面から別名を管理する。`/v1/models` には既定の条件で主経路を持つ別名も載せる。グラフは既定でカタログを対象に、OpenAI Chat、トークン数 0、非ストリーム、会話 ID なしで評価する。モデル指定時はその ID を直接評価する。
- リクエスト開始時に接続ごとの送信先と単価を確定する。優先度順で最初に許可された接続から課金許可を決めた後で、Sticky と稼働状態を参照する。再試行でも評価結果を使い回す。
- **同一プロトコル時はゼロロス透過（Passthrough）**、**異種プロトコル時は純粋コアで相互変換**（OpenAI Chat ↔ OpenAI Responses ↔ Anthropic Messages ↔ Gemini、`reasoning effort` マッピング含む）。

### 4.2 フォールバック＆アカウント選択ロジック（Amp × LiteLLM Router × Magpie）
独自ルールを発明せず、実績ある3つの有名ロジックを組み合わせて分かりやすく提供します。

#### ① アカウント選択モード（モデル/ルート単位またはグローバル既定で選択可）
| モード | 由来 | 動作 | 向いている用途 |
| :--- | :--- | :--- | :--- |
| **`order`**（既定） | **Amp Model Routing** | 優先度（`0, 1, 2...`）の若い順に使い切り、上限・クールダウン時のみ次へフォールバック。 | 最も直感的。「まずサブスクA → サブスクB → クレジットキー → 従量APIキー」の明確な順列運用。 |
| **`smart`** | **Magpie (`routing=smart`)** | 対象候補（特に複数サブスク）のうち、残枠があり**リセット時刻が最も近いアカウント**を優先消費し、5時間/週次リセット時の枠の無駄を最小化。 | Claude / ChatGPT / Gemini のサブスクを複数持っている場合に最強。 |
| **`least-used`** | **LiteLLM (`usage-based-routing`) / Magpie (`usage`)** | 直近ウィンドウの使用率（RPM/TPM・当日使用量比率）が最も低いアカウントを選択。 | 複数APIキーでレート制限を均等分散したい場合。 |

#### ② 会話の張り付き（Sticky Session — Amp / Magpie 方式）
- `x-amp-thread-id` / `x-session-id`（または会話識別ヘッダ）が存在する場合、同一スレッドは初回に応答したアカウントへ固定し、上流の Prompt Cache ヒット率を最大化。そのアカウントが上限・クールダウンになった時点でのみ次アカウントへ引き継ぐ。

#### ③ 障害・上限検知＆クールダウン（LiteLLM Router 標準ロジック）
LiteLLM Router の実績ある `allowed_fails` / `cooldown_time` ルールを `(connection × model)` 粒度で採用します：

| 発生事象 | LiteLLM準拠のクールダウン動作 | フォールバック動作 |
| :--- | :--- | :--- |
| **`429 RateLimit` / `402 Quota`** | `allowed_fails` を待たず **即時クールダウン**。`Retry-After` または `x-ratelimit-reset-*` / `anthropic-ratelimit-*` のリセット時刻まで正確に停止（ヘッダ欠落時は短期60秒 / クォータ系60分）。 | 次の適格アカウントへ自動フォールバック（リトライ履歴は上限4件のフラット配列）。 |
| **`5xx` (500/502/503/504/529)・タイムアウト・SSE途中 `overloaded_error`** | 60秒スライディング窓で失敗数をカウントし、**`allowed_fails`（既定: 3回）到達で `cooldown_time`（既定: 60秒、連続時指数延長）クールダウンへ移行**。 | SSE開始前なら別アカウントへ即フォールバック。SSE送信開始後の障害は再試行せず、失敗を記録しエラーイベントまたは切断で終了。 |
| **`401` / `403` 認証エラー** | OAuthなら1回だけ `SingleFlight` リフレッシュ試行。それでも失敗なら **即時クールダウン＋`auth_error` 状態マーク**。 | 次アカウントへフォールバック（ログ・MCPステータスで再認証を通知）。 |
| **`400 BadRequest`** | クールダウン対象外（クライアント誤りのため）。 | フォールバックせず即座にクライアントへ返却。 |
| **クールダウン復帰** | `cooldown_until` 経過で自動復帰（Half-Open 1リクエスト成功で正常化）。 | — |

#### ④ コスト暴走ガード（Amp Precedence 保護ルール）
- 各 Connection に `billing_kind`（`subscription` | `credits` | `free` | `paid`）と `allow_paid_fallback`（既定: `false`）を持たせます。
- **定額保護**　稼働状態やStickyで候補を絞る前に、設定上の主経路から課金許可を確定する。主経路が定額・無料・クレジットなら明示許可がない限り従量課金を全試行で除外する。429、5xx、認証失敗、既にクールダウン中の場合も同じ。従量経路間では `max_cost_multiplier` を適用する。
- 日次・月次予算は全モデルで共有する。アカウント単位で上限確認と予約を不可分に行い、使用量の確定後に精算する。予算を使い切った場合は対象期間の更新まで停止する。
- 応答ヘッダに `x-vamp-connection`, `x-vamp-model`, `x-vamp-fallback-count` を付与。費用は確定後に `get_usage` で参照する。

---

## 5. 最新仕様準拠 Streamable HTTP MCP サーバー設計 (`POST /mcp`)

MCP トランスポートは **Streamable HTTP (`POST /mcp`)** に一本化し、Blood 公式の `pkg/mcp` と `pkg/http` を使って **最新 MCP `2026-07-28` 仕様** と **現行 `2025-11-25` クライアント互換** の両方を厳密に実装します。

### 5.1 プロトコル仕様準拠（`2026-07-28` & `2025-11-25` デュアル世代）
- **Modern 世代（`2026-07-28` — ステートレス・ハンドシェイク不要）**:
  - `server/discover` による機能ディスカバリ、セッションレス実行。
  - **必須ヘッダ厳格検証**:
    - `MCP-Protocol-Version: 2026-07-28`（ボディ `_meta["io.modelcontextprotocol/protocolVersion"]` と一致チェック。不一致時は HTTP 400 + JSON-RPC `-32020 HeaderMismatch`、未対応バージョンは HTTP 400 + `-32022 UnsupportedProtocolVersion` と対応版配列を返却）
    - `Mcp-Method`（全リクエスト必須、ボディ `method` と一致検証）
    - `Mcp-Name`（`tools/call`, `resources/read`, `prompts/get` で必須、`=?base64?...?=` センチネル復号対応＋ボディと一致検証）
    - 未実装メソッドは HTTP 404 + JSON-RPC `-32601 Method not found`
  - **最新レスポンスエンベロープ**: `"resultType": "complete"`, `_meta["io.modelcontextprotocol/serverInfo"]`, キャッシュ可能メソッド（`server/discover`, `tools/list`, `resources/list`, `resources/read`）の `ttlMs` / `cacheScope: "private"`、`outputSchema` + `structuredContent` の構造化返却に対応。
  - **リクエストスコープ SSE ストリーミング**: 通常ツールは `Content-Type: application/json`、長時間実行ツール（`check_access` 等）でクライアントが `Accept: application/json, text/event-stream` と `_meta.progressToken` を指定した場合は `Content-Type: text/event-stream` + `X-Accel-Buffering: no` で `notifications/progress` を逐次流し最終レスポンスでクローズ（クライアント切断＝キャンセルとして処理）。
- **Handshake 世代互換（`2025-11-25` / `2025-06-18`）**:
  - Claude Code / Cursor / Amp など既存 MCP クライアントが `initialize` を送ってきた場合は `2025-11-25` をネゴシエートし、暗号論的に安全な `MCP-Session-Id` 発行・検証、`notifications/initialized` 等への `202 Accepted`、`DELETE /mcp` でのセッション終了、`GET /mcp` への `405 Method Not Allowed` を仕様どおり処理。
- **トランスポートセキュリティ（仕様 MUST 要件）**:
  - 全リクエストで `Origin` ヘッダを検証し、不正な `Origin` は HTTP `403 Forbidden` で拒否（DNSリバインディング防御）。
  - `127.0.0.1` のみで待ち受け、MCP の管理操作で `Authorization: Bearer <VAMP_PROXY_MASTER_KEY>` を必須とする。

### 5.2 提供 MCP ツール & リソース
すべてのツールに厳格な `inputSchema` / `outputSchema`（`structuredContent`）を定義し、設定変更系ツールは SQLite 更新と同時にデータプレーンのインメモリ・スナップショットを即座にアトミック更新します。

| カテゴリ | ツール名 | 役割 |
| :--- | :--- | :--- |
| アカウント管理 | `list_connections` | 全アカウント（APIキー＋サブスク）を優先度順・状態・クールダウン・マスク済みキー・当月Usage付きで一覧取得 |
| アカウント管理 | `add_connection` | ローカルで事前登録した認証情報の参照IDと許可済みの送信先を組にして指定。MCPから任意の環境変数や秘密値を渡せないようにする。 |
| アカウント管理 | `update_connection` | CEL 式・優先度・課金種別・フォールバック方針の更新。認証情報と送信先の制約は登録時と同じ。認証ヘッダの上書きは禁止。 |
| アカウント管理 | `remove_connection` | アカウント削除 |
| サブスク連携 | `import_cli_subscriptions` | ローカルの `~/.codex/auth.json` / `~/.claude/.credentials.json` / `~/.gemini/oauth_creds.json` 等を検出して安全にインポート |
| サブスク連携 | `start_subscription_login` / `complete_subscription_login` | ChatGPT / Claude / Gemini の OAuth / Device-Code ログインURL発行と完了登録 |
| 優先度・状態 | `set_priority` | 優先度変更（`0` = 最優先、他を自動シフト） |
| 優先度・状態 | `set_connection_state` | `activate` / `deactivate` / `pause`（期限指定可）/ `resume` |
| モデル別名 | `list_model_aliases` / `set_model_alias` / `remove_model_alias` | 別名と正規 ID の対応を一覧・登録・更新・削除 |
| ルーティング設定 | `set_routing_policy` | 選択モード（`order` / `smart` / `least-used`）、LiteLLMクールダウン設定（`allowed_fails` / `cooldown_sec`）、Sticky設定を変更 |
| ルーティング検証 | `get_routing_graph` | カタログまたは指定モデルの「主経路 → フォールバック経路」の解決グラフを取得 |
| ルーティング検証 | `explain_route` | 特定 `model`（＋任意で `protocol` / `input_tokens` / `max_output_tokens` / `stream` / `thread_id`）の選択理由・リマップ後ID・フォールバック候補をドライラン表示 |
| 疎通テスト | `check_access` | 指定アカウントまたは `provider/model` にライブ疎通テストを実行し、実担当アカウント・応答モデル・レイテンシを返却（SSE進捗通知対応） |
| Usage・上限 | `get_usage` | 期間別・アカウント別・モデル別のトークン数・推定コスト（USD）・キャッシュヒット率・429/フォールバック回数を集計 |
| Usage・上限 | `get_limits_status` | 各アカウントの予算残・サブスク5時間/週次残枠・上流レート制限ヘッダ・クールダウン解除予定時刻を表示 |
| Usage・上限 | `set_account_limits` | RPM/ITPM/OTPM・日次/月次予算上限・`allow_paid_fallback`・`max_cost_multiplier` を設定 |
| 診断 | `get_recent_requests` | 直近リクエストのメタデータ（担当アカウント・フォールバック履歴・TTFT・トークン・エラー種別、本文なし） |

**MCP リソース**: `vamp://connections`, `vamp://routing/graph`, `vamp://usage/summary`, `vamp://limits/status`

---

## 6. Blood組み込み SQLite (`bsqlite` / `sql.sqlite`) & セキュリティ設計

### データベース構成
- 単一の `sql.sqlite.Open` プールをタスク共有（WAL モード + 並行リーダー4本 + FIFO ライタ調停 + `busy_ms: 5000` + `StmtCache.Lru { cap: 64 }`）。
- ホットパスはインメモリ・スナップショットのみで完結し、Usage とランタイム状態はバックグラウンドのバッチライター（`sql.batch()` + `sql.tx_retry`）で非同期永続化。
- すべて `sql"..."` パラメータ化クエリ・`@derive(sql.Table)`・`sql.migrate` のみ使用（SQLi 構造的排除）。
- 主要テーブル: `connections`, `oauth_tokens`（暗号化済み access/refresh token・有効期限・アカウント識別子）, `account_limits`, `account_runtime_state`, `usage_events`, `model_catalog`, `model_aliases`, `routing_settings`, `audit_log`。

### セキュリティ（個人用 Credential Vault）
- ループバック限定。推論には発行・失効可能な API キーを使う。管理 API と MCP には `VAMP_PROXY_MASTER_KEY` を使い、保存データの暗号鍵とは分ける。`vamp init` が未設定時に管理用の鍵を `~/.config/vamp/env`（0600）に生成し、`serve` と `--live` は明示した環境変数を優先して読み込む。
- 推論専用の `--inference-only --port 8788` はサービス別のキーだけを受け付け、管理画面・MCP・ヘルスチェックを提供しない。`--with-inference` は同一プロセスで通常の待ち受けと推論専用の待ち受けを分ける。通常ポートを転送しない。
- 発行・交換は CLI に限定し、秘密値はその時だけ返す。モデル、接続、上流 ID、課金可否を送信前に検査する。月額・毎分の予約を DB に記録し、同時実行数はプロセス内で制限する。外部接続を検討する場合は [Cloudflare 用設定](deploy/README.md) を参照する。
- APIキー・OAuthトークンは `VAMP_MASTER_KEY` または `0600` 鍵ファイル（`~/.config/vamp/master.key`）で AES-256-GCM 暗号化（Fail-Closed）。
- 厳格な Allowlist JSON パース（ユーザーリクエストから上流URL/認証/ログ先の上書き不可）。
- Egress ホワイトリスト（プライベートIP・クラウドメタデータIP `169.254.169.254` 等を既定ブロック、ローカル推論のみ `allow_private_host: true` で許可）。
- プライバシー既定 `NO_CONTENT`（プロンプト・応答本文はDB/ログに保存しない）。

---

## 7. リポジトリ構成（100% Pure Blood）

```text
upamune/vamp/
├── package.blood                 # Blood パッケージ定義 (http, tls, sql, sql.sqlite, mcp, std.crypto)
├── Makefile                      # blood check / test / lint / build ショートカット
└── src/
    ├── main.blood                # CLI (serve / login / import / status / usage / graph / check)
    ├── core/                     # 純粋コア（I/Oなし — property test & verify 対象）
    │   ├── mapping.blood         # CEL 式の型検査・評価とモデル ID の検証
    │   ├── router.blood          # Amp優先度 + Magpie(order/smart/least-used) + Sticky + Graph
    │   ├── cooldown.blood        # LiteLLM方式 allowed_fails / cooldown_time / 429即時停止
    │   ├── ratelimit.blood       # RPM/ITPM/OTPM トークンバケット（事前予約＆usage精算）
    │   ├── protocol.blood        # OpenAI Chat / Responses / Anthropic / Gemini 変換 + reasoning effort
    │   └── pricing.blood         # モデルカタログ＆マイクロUSDコスト計算
    ├── store/                    # Blood組み込み SQLite (sql.sqlite / bsqlite) & Vault
    │   ├── db.blood              # sql.sqlite.Open (WAL + Reader Pool) 初期化
    │   ├── migrations.blood      # sql.migrate スキーマ定義
    │   ├── vault.blood           # AES-256-GCM 暗号化（APIキー・OAuthトークン、Fail-Closed）
    │   ├── repo.blood            # connections / tokens / usage / limits / audit リポジトリ
    │   └── snapshot.blood        # ホットパス用インメモリ・スナップショット＆非同期Usageライター
    ├── auth/                     # 認証バックエンド群
    │   ├── oauth.blood           # 共通 OAuth PKCE / Device Code / SingleFlight 自動リフレッシュ
    │   ├── codex_sub.blood       # ChatGPT サブスク (Codex OAuth + ~/.codex/auth.json インポート)
    │   ├── claude_sub.blood      # Claude サブスク (OAuth/setup-token + T3 Code/Magpie式 CLIブリッジ)
    │   └── gemini_sub.blood      # Gemini サブスク (Code Assist OAuth + ~/.gemini/oauth_creds.json)
    ├── proxy/                    # HTTP データプレーン
    │   ├── server.blood          # BoundServer (/v1/*, /v1beta/*, /mcp, /healthz)
    │   ├── upstream.blood        # tls (TLS 1.3) 上流クライアント + Egress検証 + LLMタイムアウト
    │   ├── sse.blood             # http.SseParser / sse_writer 中継 + usage抽出 + overloaded_error検知
    │   └── executor.blood        # フォールバック実行ループ・レート制限ヘッダ解析・自動クールダウン
    └── mcp/                      # 組み込み Streamable HTTP MCP サーバー (pkg/mcp)
        ├── http_transport.blood  # 2026-07-28 & 2025-11-25 Streamable HTTP + ヘッダ検証 + Origin検査 + SSE進捗
        ├── server.blood          # カタログ・ツール・リソース登録とディスパッチ
        └── tools.blood           # 全管理・診断・サブスク連携ツールの実装
```

### Phase 0 で確認した v0.0.26 との差異

上の構成と本文の記述より、次を優先する。

- **依存の宣言**　`std.crypto`・`std.Redacted`・`std.Tape`・`cli` は標準ライブラリなので `deps` に書かない。`HttpStream` で HTTPS に接続するには `http.tls` が別に要る。`bsqlite`・`tls.io`・`schedule` は推移的依存で、`grants` で権限を与える。
- **秘密値のゼロ化**　`std.Redacted` は表示と JSON 出力を伏せるだけで、メモリを消去しない。マスターキーや復号後の鍵には `std.crypto.Secret`（linear、明示的に `wipe`）を使う。
- **MCP の HTTP 層**　`mcp` は I/O を持たない `Session` と stdio だけを提供する。Streamable HTTP、ヘッダ検証、`-32020`、`MCP-Session-Id`、Origin 検査は自前で実装する。
- **SQLite の既定値**　`sql.sqlite.Open` の `readers` は既定 0。並行リーダーは `readers: 4` と明示する。
- **テストの置き場所**　`foo.blood` の隣に `foo_tests.blood` を置く。公式パッケージの疎通確認と、`verify`・PBT・`@budget`・`blood bench` の雛形は `src/smoke/` にある。

### Phase 2 で決めた差異

- **認証情報と送信先の対応**　`credentials` 表を加え、認証情報ごとに送ってよい送信先（`origin`）を 1 つ保存する。接続の登録時に照合し、暗号化の AAD にも含める。登録時と違う送信先では復号に失敗する。
- **DB を開く手順**　リーダーは、開いた時点で WAL の DB ファイルがないと作られない。`prepare_database` で先にファイルを作り、その後 `open_options` で開いて `configure_session` を呼ぶ。
- **`synchronous = FULL`**　既定の `NORMAL` は電源断で直近のコミットを失う。更新後の OAuth リフレッシュトークンを失わないよう `FULL` にする。
- **スナップショットのロック**　`std.sync.Shared` の参照を `Mutex` の下で取得・差し替える。ロックフリーではないが、ロック中に行うのは参照数の増減だけ。稼働状態は別の 1 つの `Mutex` で守る。
- **保存の経路**　使用量は有界キューに入れ、満杯なら捨てて数える。予算の消費額・利用枠・認証エラーはキューに流さず、変わった接続の最新値だけを同じトランザクションで保存する。異常終了では、最後の保存（通常 1 秒以内）より後の分を失う。
- **ファイルの分割**　`src/store/` に `credentials`・`usage`・`audit`・`names`・`url`・`runtime`・`writer` を加える。

### Phase 3 で決めた差異

- **ストリームの開始**　上流の応答ヘッダではなく、最初の有効なイベントを見てからクライアントに 200 を返す。200 のあとすぐに届く `overloaded_error` でもフォールバックできる。送信を始めた後は再試行しない。
- **待ち受け**　`BoundServer` を使わず、受付 1 本と固定数のワーカーで処理する。1 接続 1 リクエストで、応答ごとに接続を閉じる。`Transfer-Encoding: chunked` のリクエストは 501 を返す。
- **変換できないリクエスト**　意味を変えずに変換できないフィールドがあれば、その接続を飛ばして次を試す。どの接続でも表せなければ 400 を返す。
- **メタデータ IP**　`allow_private_host` を許可した接続でも、クラウドのメタデータ IP には接続しない。
- **使用量が分からない応答**　同じプロトコルの Chat ストリームで `include_usage` がなければ、本文を変えずに透過し、予約した見積もり額をそのまま課金額とする。
- **ゲートウェイが作った思考ブロック**　変換した思考には署名がない。`vamp-unsigned` と印を付け、次のリクエストで上流に送る前に取り除く。
- **認証の差し替え**　`AuthProvider` が認証ヘッダと、必要なら接続済みのソケット（CLI ブリッジ）を渡す。Phase 4 はこの実装を加える。
- **ファイルの分割**　`src/core/protocol.blood` を `protocol_request`・`protocol_response`・`protocol_stream` に分け、ヘッダ解析を `upstream_headers` に置く。`src/proxy/` に `auth` と `reply` を加える。
- **テストの依存**　HTTPS のモック上流のため、`tls.io` を `test_deps` に加える。

### Phase 4 で決めた差異

- **上流の種類**　Codex・Code Assist・`claude` コマンドの違いは、プロトコルと `base_url` から決まる `vamp.core.Backend` で表す。DB に列を加えない。
- **トークンの世代**　401 を受けたら、送ったトークンのハッシュを保存済みのものと比べ、すでに変わっていれば更新しない。同じ認証情報の更新は `SingleFlight` で 1 回にまとめる。
- **ログインのセッション**　`SecureMap` は線形値を持てないので、`Mutex` の下の一覧に最大 16 件、15 分まで保持する。再起動すると失われる。`state` が違うコールバックではセッションを消さない。
- **Device Code**　対応するのは Codex 独自の手順だけ。RFC 8628 の汎用の手順は使う相手がないので作らない。Claude のブラウザログインも作らず、`setup-token` とインポートだけにする。
- **公式クライアントを装わない**　`User-Agent` は `vamp` とし、公式 CLI のシステムプロンプトも付けない。上流が断ることはありうる。Google の OAuth クライアント ID とシークレットは埋め込まず、設定で渡す。
- **Codex の制限**　常にストリームで受け、非ストリームのクライアントには 1 つの応答にまとめて返す。出力長や `temperature` など、受け付けない項目は取り除く。
- **`claude` コマンド**　1 リクエストごとに起動し、接続済みのソケットの対で HTTP として応答する。ツールは MCP サーバーとして見せるだけで、コマンドには実行させない。複数ターンの会話は 1 つの文章にまとめる。`stop_sequences` やツールの強制指定があれば別の接続を試す。追加料金の枠に入ったら 429 とする。
- **Phase 3 の不具合の修正**　非ストリームの応答がすべて `Content-Length: 0` になっていた。本文を書く前に長さを確定していたため。結合テストの共通部分で、長さと本文の一致を毎回確かめる。
- **ファイルの分割**　`src/auth/` に `manager`・`login`・`import`・`claude_cli`・`cli_protocol`、`src/core/` に `backend` を加える。プロキシを通す結合テストは、モックを共有するため `src/proxy/subscription_tests.blood` に置く。

### Phase 5 で決めた差異

- **`/mcp` の接続**　サービスにはせず、管理用トークンを確かめた `proxy.Server` が `vamp.mcp.serve` を直接呼ぶ。Blood はレイヤーの操作の中での `fork` を認めず、進捗を送りながら切断を待てないため。Phase 3 の `McpEndpoint` は削除した。
- **検査の順序**　管理用トークン（401）、`Host` と `Origin`（403）、メソッド（405）、`Content-Type` と `Accept`（415・406）、本文とヘッダの一致（400）の順に調べる。
- **旧世代のセッション**　覚えるのはプロトコルの版と期限だけ。リクエストごとに `mcp.Session` を作って `initialize` を再生するので、同じセッションの同時のリクエストは待ち合わない。最大 64 件、最後の使用から 12 時間で捨てる。
- **CLI と MCP の共通化**　`status`・`usage`・`graph`・`check` は MCP と同じツールの処理を呼ぶ。既定では DB を直接読む。`--live` を付けると、動作中のゲートウェイの `/mcp` に `VAMP_PROXY_MASTER_KEY` で問い合わせ、メモリ上のクールダウンなども表示する。
- **CLI は稼働状態を保存しない**　動作中のゲートウェイの値を古い値で上書きしないため。`--live` のない `vamp check` は使用量も記録しない。
- **別プロセスの変更の反映**　監査ログの最後の ID を設定の版とみなす。動作中のゲートウェイは約 1 秒ごとに比べ、変わっていれば読み直す。CLI でログインした後に再起動しなくてよい。
- **認証情報のない接続**　`credential_ref` を省略できるのは、送信先がループバックの場合だけ。
- **ログイン**　秘密値は標準入力か、表示を止めた端末の入力から読む。同じ ID で再度ログインすると秘密値を差し替える。`vamp login api-key` は認証情報だけを登録し、接続は MCP の `add_connection` で作る。Gemini の OAuth クライアントは `VAMP_GEMINI_CLIENT_ID` と `VAMP_GEMINI_CLIENT_SECRET` で渡す。
- **systemd の隔離**　権限が必要な設定はユーザーユニットを起動できなくするので含めない。非特権のユーザー名前空間が禁じられた環境では、`ProtectSystem` などのファイルの隔離が警告なしに無視される。
- **`unwired_export` の許可**　外した。テストだけが使う関数はテストのファイルに移した。認証情報の削除とモデル単価の登録・削除は、呼ぶツールもコマンドもないので `priv` にして残す。監査ログを見る手段もまだない。
- **ファイルの分割**　`src/mcp/` に `sessions`・`types`・`views`・`catalog`、`src/proxy/` に `probe`（疎通確認）、`src/cli/` に `args`・`setup`・`calls`・`commands`・`render`・`login`・`serve` を加える。

### Phase 6 で決めた差異

- **結合テストの置き場所**　`src/e2e/` に置く。上流ごとに別のモックを立て、接続の追加も上限の設定も `/mcp` から行う。`src/proxy/` と `src/mcp/` の結合テストは部品の境界を細かく調べるもので、そのまま残す。
- **全体の性能計測**　負荷をかけるプログラムは使い捨てとし、リポジトリに入れない。条件と結果は `README.md` に載せる。比較できるように残すのは `blood bench` だけ。
- **Amp の接続**　Amp 専用のエンドポイントは実装していないので、Amp の推論はまだ中継できない。対応するのは `x-amp-thread-id` と `/mcp` だけ。
- **本体の変更**　なし。結合テストで見つかった不具合はなかった。

---

## 8. 段階的実装ロードマップ（`main` へ順次プッシュ）

各フェーズごとに `blood check` / `blood test` / `blood build` 通過を確認し、動作する垂直スライスを `main` へプッシュしていきます。

1. **Phase 0: Blood 環境構築 & プロジェクト雛形**
   - Linux AMD64 環境へ Blood `v0.0.26` を導入し、`http`, `tls`, `sql`, `sql.sqlite`, `mcp`, `std.crypto` がすべてビルド＆テスト通過する雛形を作成・プッシュ。
2. **Phase 1: Pure Core（CEL ルーティング・LiteLLMクールダウン・Magpie選択モード）**
   - 接続ごとの CEL 式のコンパイルと評価、優先度・Sticky・`order`/`smart`/`least-used` 選択、LiteLLM式 `allowed_fails` / `cooldown_time`、RPM/TPM トークンバケットを純粋コアとして実装。
   - Property-Based Testing（`--fuzz`）と `verify` モデル検査で、定額保護・クールダウン遷移・優先度不変条件を検証。
3. **Phase 2: `bsqlite` 永続化・Vault暗号化・ホットリロード基盤**
   - `sql.sqlite`（WAL + Reader Pool）スキーママイグレーション、AES-256-GCM 暗号化（APIキー＆OAuthトークン）、ロックフリー設定スナップショット＆非同期バッチ Usage ライターを実装。
4. **Phase 3: HTTP データプレーン & APIキー系マルチプロトコル中継・自動フォールバック**
   - `/v1/chat/completions`, `/v1/responses`, `/v1/messages`, `/v1beta/models/...`, `/v1/models` の受付、同一プロトコル透過＆異種プロトコル変換、`tls` 上流クライアント、SSE中継（`usage` 抽出・`overloaded_error` 検知）、429/5xx/予算上限の自動クールダウン＆フォールバックを実装。
5. **Phase 4: サブスクリプション認証バックエンド（ChatGPT / Claude / Gemini）**
   - 共通 OAuth PKCE / Device Code / `SingleFlight` リフレッシュ基盤を実装。
   - ChatGPT (`codex_sub`: OAuth + `~/.codex/auth.json` インポート + 5h/週次枠追跡)、Claude (`claude_sub`: `setup-token` / `.credentials.json` + T3 Code/Magpie式 `claude` CLI ブリッジ)、Gemini (`gemini_sub`: AI Credits キー対応 + Code Assist OAuth / `~/.gemini/oauth_creds.json` インポート) を実装。
6. **Phase 5: 最新 Streamable HTTP MCP サーバー (`POST /mcp`) & CLI**
   - MCP `2026-07-28`（Modern: `MCP-Protocol-Version` / `Mcp-Method` / `Mcp-Name` 検証・`server/discover`・`structuredContent`・SSE進捗・Origin検査）と `2025-11-25`（`initialize` / `MCP-Session-Id` / `DELETE`）のデュアル準拠 Streamable HTTP サーバーおよび全ツール・リソースを実装。
   - CLI（`vamp serve`, `vamp login`, `vamp import`, `vamp status`, `vamp usage`, `vamp graph`, `vamp check`）と `systemd` ユーザーユニット例を追加。
7. **Phase 6: E2E結合テスト・性能計測・ドキュメント**
   - モック上流サーバーで複数アカウント間フェイルオーバー（429/529/予算超過/SSE途中切断）・クロスプロトコル Tool Use・MCP `2026-07-28` & `2025-11-25` 適合テストを実施。
   - レイテンシ・メモリ使用量ベンチマークと、`README.md`（Claude Code / Codex / T3 Code / Amp / MCP クライアント接続手順）を整備。
