# vamp

Linux AMD64 向けの個人用 LLM ゲートウェイ。Blood の機能と性能を検証する実験プロジェクト。

## 現在の作業範囲

実装済みのゲートウェイ、管理 Web UI、配布物、公開サイトを保守している。まず [PLAN.md](PLAN.md) の開発方針と対象の節を読み、現行の仕様・コマンドはソースと [README.md](README.md)、Blood のバージョンは `workspace.blood` で確認する。ロードマップだけを根拠に機能追加、push、リリース、デプロイを行わない。

## 実装方針

- ゲートウェイ本体とそのテスト、形式検証、ベンチマークを Blood で書く。FFI は使わず、TLS・暗号・SQLite も純 Blood の公式実装を使う。Lean と Quint はスキルのみ残し、ツールや依存を追加しない。
- ルーティング、課金判定、予算予約の計算を I/O から分離する。従量課金への切替許可は候補の絞り込み前に決め、再試行でも維持する。SSE 送信開始後は再試行しない。
- 未監査の TLS・暗号を使うため、ループバック限定で運用する。管理用と推論用の認証を分ける。テストにはモック上流とダミー認証情報を使い、秘密値や会話本文をログやテストデータに残さない。
- 管理 Web UI は `ui/` の React と TanStack Router / Query を Vite でビルドする。管理画面とアセット、管理 API はすべて `/admin` 配下に置く。管理画面はパスキーのみ。`ui/runtime/passkey.js` はブラウザの WebAuthn 呼び出しだけに限定し、検証とセッション管理は Blood に置く。管理 API の認証に加え、Host・Origin・操作時のカスタムヘッダーの検査を維持する。公開用の `website/` からローカルの管理 API に接続しない。
- 公開サイトと管理画面の操作やリンクには文字記号をアイコン代わりに使わず、用途に合うローカルの SVG を使う。装飾アイコンは支援技術から隠し、アイコンだけのボタンには操作名を付ける。
- 実プロバイダーへの疎通、手元の CLI 認証情報の取り込み、課金を伴う操作は明示依頼がある場合に限る。

## Web UI

- `ui/src/theme.css` と `ui/src/components/ui/` の shadcn/ui（UI SDK Nova）を共有する。状態は文字とローカル SVG で示し、丸いタグで囲まない。汎用フックの自作前に `@mantine/hooks` を確認する。
- ルートは `ui/src/main.tsx` で定義し、API の読み込み時に Effect Predicate で応答を検査する。Storybook と Vite のプレビューは合成データに限定する。

## 検証

- 管理画面は `mise run ci` で検査する。画面や部品を変更したら `mise run storybook` で狭い画面と長いデータを確認する。

- Linux AMD64 で `blood pkg fetch` 後に `make check lint test test-release build` を実行する。PBT は `std.Tape` と `blood test --fuzz` を使い、最小化した反例を回帰テストに残す。
- `pkg/verify` の有限モデルから本体の純粋関数を呼ぶ。検査した状態・遷移と対象外の条件を報告する。全探索は `Proved` のみを合格とし、ガードを外した変異で反例を確認する。
- 性能に影響する変更は同一の Linux AMD64 環境・入力・並列度で `blood bench` を比較する。中央値、p95、ピーク RSS を記録し、課金判定と予算予約ではヒープ確保とバッファコピーも確認する。

## 公開と配布

- `make website` で `build/website/` のみを公開する。公開サイトは英語のみとし、PC とモバイルで確認する。スクリーンショットには使い捨てのダミーデータだけを使う。
- Actions 更新時は `gh actions-lock` でロックを更新し、`gh actions-lock --verify` と `actionlint` を通す。
- リリースは tagpr の PR を使う。マージ前に対象コミットの検証結果を確認し、公開後にタグ、Linux AMD64 アーカイブ、SHA-256、packslip 署名を確認する。既存タグは移動しない。

## スキル

`.agents/skills/` に実体、`.claude/skills/` に相対リンクを置く。更新時は `skills-lock.json` と取得元を照合する。スキル同梱の補助ツールは製品に組み込まない。UI スキルの導入だけで管理 Web UI を開発対象に加えない。
