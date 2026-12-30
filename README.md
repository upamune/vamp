<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/identity/vamp-dark.svg">
    <img src="docs/brand/identity/vamp-light.svg" alt="vamp" width="320">
  </picture>
</p>

<p align="center">ひとつの入口から、選んだモデルへ。</p>

vamp は、Linux AMD64 で動く個人用の LLM ゲートウェイです。手元の OpenAI・Anthropic・Google の API キーと、ChatGPT・Claude・Gemini のサブスクリプションを 1 つのエンドポイントにまとめます。

- **4 つの API に対応**　Chat Completions、Responses、Messages、Gemini の `generateContent` を受け付け、必要なら互いに変換します。ツール利用と SSE も変換します。
- **アカウントの自動切り替え**　429、5xx、予算超過、認証の失敗を見て、次のアカウントに送り直します。
- **定額の保護**　定額のアカウントが使えないときも、許可しない限り従量課金には切り替えません。
- **MCP で管理**　アカウントの追加、優先順位の変更、使用量の確認を AI エージェントから行えます。

全体を [Blood](https://github.com/anomalyco/blood) だけで書いています。FFI は使いません。設計は [PLAN.md](PLAN.md)、ロゴとキャラクターは [ブランドガイド](docs/brand/README.md) にあります。

## 使う前に

> [!WARNING]
> Blood の機能と性能を確かめるための実験です。大事な用途には使わないでください。

- **TLS と暗号は監査を受けていません。** 上流との TLS 1.3 も保存時の AES-256-GCM も、純 Blood の実装です。
- **実際のプロバイダーではまだ確かめていません。** テストはすべて、モックの上流と作り物の認証情報で行っています。サブスクリプションの利用は、提供元の規約や仕様の変更で断られることがあります。利用できるかは各自で確かめてください。
- **ループバックでだけ待ち受けます。** ほかのアドレスを指定すると起動しません。リバースプロキシなどで外に公開しないでください。
- **トークンは 2 つに分かれています。** 推論 API は `VAMP_CLIENT_TOKEN`、`/mcp` は `VAMP_ADMIN_TOKEN` だけを受け付けます。
- **会話の本文は記録しません。** 保存するのはモデル名、トークン数、費用、遅延、エラーの種類だけです。本文を記録する設定はありません。

## 始め方

[Blood](https://github.com/anomalyco/blood) v0.0.26 が必要です。

```sh
make build                                        # build/vamp ができる
install -Dm755 build/vamp ~/.local/bin/vamp
vamp init                                         # DB と暗号鍵を ~/.config/vamp に作る

(umask 077; printf 'VAMP_CLIENT_TOKEN=%s\nVAMP_ADMIN_TOKEN=%s\n' \
  "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > ~/.config/vamp/env)
set -a; . ~/.config/vamp/env; set +a

vamp login codex                                  # アカウントを登録する
vamp serve                                        # http://127.0.0.1:8787
```

`~/.config/vamp/master.key` は必ずバックアップしてください。失うと、保存した認証情報を読めなくなります。

### 常駐させる

```sh
install -Dm644 deploy/vamp.service ~/.config/systemd/user/vamp.service
systemctl --user daemon-reload
systemctl --user enable --now vamp
loginctl enable-linger                            # ログアウト後も動かす場合
```

ユニットは、上で作った `~/.config/vamp/env` を読みます。

Ubuntu 24.04 以降など、非特権のユーザー名前空間を制限した環境では、`ProtectSystem` や `ProtectHome` によるファイルの隔離が警告なしに無視されます。次のコマンドが失敗すれば、隔離は効いています。

```sh
systemd-run --user --wait --pipe -p ProtectHome=read-only touch ~/x
```

## アカウントを登録する

### サブスクリプション

| 対象 | コマンド | 備考 |
| --- | --- | --- |
| ChatGPT | `vamp login codex` | ブラウザがなければ `--device` |
| Claude | `claude setup-token` の後に `vamp login claude` | トークンを標準入力から読む |
| Claude（公式コマンド経由） | `vamp login claude-cli --config-dir <絶対パス> --binary <絶対パス>` | ログイン済みの `claude` を 1 リクエストごとに起動する |
| Gemini | `vamp login gemini` | 自分で作った OAuth クライアントを `VAMP_GEMINI_CLIENT_ID` と `VAMP_GEMINI_CLIENT_SECRET` に入れておく |
| Gemini（AI Pro・Ultra のクレジット） | `vamp login gemini-key` | API キーを標準入力から読む |
| ほかの CLI のログイン | `vamp import` | Codex、Claude Code、Gemini CLI の認証情報を取り込む |

どれも接続まで作ります。`--id` を変えれば、同じサービスのアカウントをいくつでも登録できます。Gemini の OAuth を systemd で使うときは、クライアント ID とシークレットを `~/.config/vamp/env` にも書きます。`claude-cli` を使うときは、その設定ディレクトリをユニットの `ReadWritePaths` に加えます。

### API キー

先に鍵を登録し、次に MCP の `add_connection` で接続を作ります。鍵は、`--origin` で指定した送信先にしか送られません。

```sh
vamp login api-key --id openai-main --provider openai --origin https://api.openai.com
```

`add_connection` に渡す引数の例です。

```json
{
  "id": "openai-api",
  "provider": "openai",
  "protocol": "openai-responses",
  "billing": "paid",
  "base_url": "https://api.openai.com",
  "credential_ref": "openai-main",
  "mapping": "openai/*"
}
```

`protocol` は `openai-chat`、`openai-responses`、`anthropic-messages`、`google-genai` のどれか、`billing` は `subscription`、`credits`、`free`、`paid` のどれかです。ループバックのサーバーを使うときだけ、`credential_ref` を省略できます。

## コマンド

| コマンド | 内容 |
| --- | --- |
| `vamp init` | 暗号鍵と DB を作る。すでにあるものは変えない |
| `vamp serve` | ゲートウェイを起動する。`--port`（既定 8787）、`--workers`（同時に処理する数、既定 32） |
| `vamp login <種類>` | サブスクリプションか API キーを登録する |
| `vamp import` | ほかの CLI のログインを取り込む。`--vendor` で絞る |
| `vamp status` | アカウント、上限、クールダウンを表示する |
| `vamp usage` | トークン数と費用を集計する。`--period today`、`--by model` など |
| `vamp graph` | 経路を表示する。`--explain --model <モデル>` で、選ばれる理由と外れる理由を示す |
| `vamp check` | 短いリクエストで疎通を確かめる。`--connection` か `--model` を指定する |

`status`・`usage`・`graph`・`check` は `--json` に対応しています。詳しくは `vamp <コマンド> --help` を見てください。

`status`・`graph`・`check` は、ふだん DB を直接読みます。`--live` を付けると動作中のゲートウェイに問い合わせ、メモリ上にしかないクールダウンなども反映します。これには `VAMP_ADMIN_TOKEN` が必要です。`--live` のない `check` も上流にリクエストを送りますが、使用量には記録しません。

## クライアントをつなぐ

以下の `$VAMP_CLIENT_TOKEN` は、`~/.config/vamp/env` に書いた値です。モデルは `anthropic/claude-opus-5-6` のように `提供元/モデル` で指定します。提供元を省けるのは、組み込みの価格表にあるモデルと、接続の対応表に完全一致の行があるモデルです。

設定例は各クライアントの公開文書に基づくもので、実際のクライアントとの組み合わせはまだ試していません。

### Claude Code

```sh
export ANTHROPIC_BASE_URL=http://127.0.0.1:8787
export ANTHROPIC_AUTH_TOKEN="$VAMP_CLIENT_TOKEN"
claude --model claude-opus-5-6
```

`/v1/messages/count_tokens` はありません。[Claude Code の文書](https://code.claude.com/docs/en/llm-gateway-protocol)によると、その場合は文字数から見積もります。

### Codex CLI

`~/.codex/config.toml` に書きます。

```toml
model = "gpt-6.2-sol"
model_provider = "vamp"

[model_providers.vamp]
name = "vamp"
base_url = "http://127.0.0.1:8787/v1"
env_key = "VAMP_CLIENT_TOKEN"
wire_api = "responses"
```

### T3 Code

T3 Code は Codex や Claude Code を起動するので、それぞれの設定がそのまま使えます。プロバイダーの設定画面にある環境変数の欄に、次の値を入れます。

- Claude: `ANTHROPIC_BASE_URL` と `ANTHROPIC_AUTH_TOKEN`
- Codex: `VAMP_CLIENT_TOKEN`。上の `config.toml` を置いたディレクトリを `CODEX_HOME` に指定する

### Amp

Amp から vamp を推論の接続先にすることは、まだできません。Amp 専用のエンドポイントを実装していないためです。`x-amp-thread-id` ヘッダによる会話の固定と、`/mcp` による管理には対応しています。

### SDK

```python
from openai import OpenAI
OpenAI(base_url="http://127.0.0.1:8787/v1", api_key="<VAMP_CLIENT_TOKEN>")

from anthropic import Anthropic
Anthropic(base_url="http://127.0.0.1:8787", auth_token="<VAMP_CLIENT_TOKEN>")

from google import genai
genai.Client(api_key="<VAMP_CLIENT_TOKEN>", http_options={"base_url": "http://127.0.0.1:8787"})
```

応答ヘッダの `x-vamp-connection`、`x-vamp-model`、`x-vamp-fallback-count` で、担当した接続と切り替えた回数が分かります。

## MCP で管理する

`http://127.0.0.1:8787/mcp` が Streamable HTTP の MCP サーバーです。仕様の `2026-07-28` と `2025-11-25` に対応し、`2025-06-18` のクライアントも受け付けます。

```sh
claude mcp add --transport http vamp http://127.0.0.1:8787/mcp \
  --header "Authorization: Bearer $VAMP_ADMIN_TOKEN"
```

Codex CLI では `~/.codex/config.toml` に書きます。

```toml
[mcp_servers.vamp]
url = "http://127.0.0.1:8787/mcp"
bearer_token_env_var = "VAMP_ADMIN_TOKEN"
```

このトークンを渡したエージェントは、従量課金の許可も変えられます。信頼できるものにだけ渡してください。

| 分類 | ツール |
| --- | --- |
| 接続 | `list_connections`、`add_connection`、`update_connection`、`remove_connection`、`set_connection_state` |
| ログイン | `import_cli_subscriptions`、`start_subscription_login`、`complete_subscription_login` |
| 経路 | `set_priority`、`set_routing_policy`、`get_routing_graph`、`explain_route`、`check_access` |
| 使用量と上限 | `get_usage`、`get_limits_status`、`set_account_limits`、`get_recent_requests` |

リソースは `vamp://connections`、`vamp://routing/graph`、`vamp://usage/summary`、`vamp://limits/status` の 4 つです。変更は次のリクエストから反映されます。API キーなどの秘密値は、引数でも受け取らず、応答にも出しません。

## 経路の決まり方

### モデルの対応

接続ごとに、使えるモデルを 1 行 1 ルールで書きます。最後に一致した行が勝ち、どの行にも一致しないモデルは使えません。

```text
*/*                                  # すべて許可
-google/*                            # 除外
claude-*                             # `/` のない行はモデル名だけと比べる
moonshotai/kimi-k3 -> kimi-k3-turbo  # 上流には別の名前で頼む（完全一致の行だけ）
```

### 接続の選び方

| モード | 選び方 |
| --- | --- |
| `order`（既定） | 優先度の順 |
| `smart` | 利用枠のリセットが最も近いもの |
| `least-used` | 使用率が最も低いもの |

`x-session-id` か `x-amp-thread-id` ヘッダがあれば、同じ会話は同じ接続に送り続けます。

### 失敗したとき

| 上流の応答 | 動作 |
| --- | --- |
| 429、402 | すぐにその接続を止め、次に送る。再開は上流が示した時刻。示されなければ、429 は 60 秒後、枠の使い切りは 60 分後 |
| 5xx、529、時間切れ | 次に送る。60 秒間に 3 回失敗した接続は 60 秒止める。繰り返すと最長 1 時間まで延びる |
| 401、403 | OAuth ならトークンを 1 回だけ更新して送り直す。それでもだめなら止めて次に送る |
| 400 | そのままクライアントに返す |

試すのは 1 リクエストにつき 4 接続までです。クライアントに SSE を送り始めた後は、決して送り直しません。200 の直後、最初の出力の前に届いたエラーなら、次の接続に送ります。回数と時間は `set_routing_policy` で変えられます。

### 従量課金への切り替え

最も優先度の高い接続が `subscription`・`credits`・`free` なら、`paid` の接続は候補から外れます。その接続が停止中でも、上限に達していても同じです。使ってよければ、`set_account_limits` で `allow_paid_fallback` を `true` にします。

1 日と 1 か月の予算、1 分あたりのリクエスト数とトークン数も `set_account_limits` で決めます。送る前に見積もり額を予約し、応答の使用量で精算します。

## 検証

```sh
make check lint test        # 型と所有権、静的検査、テスト
make test-release           # 最適化したテスト
make fuzz FUZZ=200          # プロパティテストをターゲットごとに 200 通り
make bench                  # ベンチマーク
```

- **結合テスト**（`src/e2e/`）　実際のソケット、SQLite、暗号化した認証情報を使い、アカウントの切り替え、プロトコルをまたぐツール利用、2 世代の MCP、秘密値が残らないことを確かめます。
- **モデル検査**（`verify`）　定額の保護、試行回数の上限、クールダウン、予算の予約を、本体と同じ関数を使った有限モデルで全探索します。モデルの外にある並行処理、ソケット、DB の障害は対象外です。
- **プロパティテスト**（`std.Tape`）　変換、SSE の分割、ヘッダや URL の解析に、任意の入力を与えます。

### 性能

2026-12-30 の実測値です。上流はすべてモックなので、実際の応答時間にはモデルの生成時間とネットワークの遅延が加わります。ほかの常駐プロセスも動く共有の仮想マシンで測っており、中央値は実行ごとに最大で 4 割ほど、p95 はそれ以上に揺れます。

| 条件 | 値 |
| --- | --- |
| OS | Ubuntu 26.04 LTS、Linux 7.0.0-38-generic、KVM |
| CPU | Intel Broadwell 世代、4 vCPU |
| メモリ | 5.7 GiB |
| ビルド | Blood v0.0.26、`blood build` の既定（release、`x86-64-v3`） |

#### ゲートウェイ全体

`vamp serve` を既定の 32 ワーカーで動かし、同じマシンの負荷生成プログラムとモック上流につなぎました。「直接」は、vamp を通さずにモック上流を呼んだ値です。3 回測り、各回の値の中央値を載せています。どちらもリクエストごとに TCP 接続を張り、平文の HTTP を使っています。上流との TLS は含みません。

| 最初のイベントまでの時間（同時 1） | 直接 中央値 / p95 | vamp 中央値 / p95 | 差 中央値 / p95 |
| --- | ---: | ---: | ---: |
| Chat を透過、本文 200 B（各回 1,000 件） | 0.63 / 1.29 ms | 1.40 / 2.76 ms | 0.74 / 1.93 ms |
| Chat を透過、本文 100 KiB（各回 500 件） | 1.41 / 2.85 ms | 2.95 / 6.31 ms | 1.50 / 4.50 ms |
| Chat を Messages に変換、本文 200 B（各回 1,000 件） | — | 1.44 / 2.71 ms | — |

「差」は、交互に送った 2 件ずつの差から求めました。

| 非ストリームの応答時間（各回 4,000 件、本文 200 B） | 直接 中央値 / p95 | vamp 中央値 / p95 | vamp の処理数 |
| --- | ---: | ---: | ---: |
| 同時 1 | 0.57 / 0.99 ms | 1.36 / 2.67 ms | 606 件/秒 |
| 同時 8 | 1.29 / 4.32 ms | 4.01 / 8.79 ms | 1,722 件/秒 |
| 同時 16 | 2.71 / 7.25 ms | 8.71 / 20.13 ms | 1,534 件/秒 |

| SSE（1 本 20,000 イベント、各回 15 回の中央値） | イベント/秒 | 出力 |
| --- | ---: | ---: |
| 直接、1 本 | 870,000 | 121 MB/秒 |
| Chat を透過、1 本 | 288,000 | 40 MB/秒 |
| Messages から Chat に変換、1 本 | 225,000 | 40 MB/秒 |
| Chat を透過、8 本同時の合計 | 707,000 | 98 MB/秒 |
| Messages から Chat に変換、8 本同時の合計 | 573,000 | 101 MB/秒 |

`vamp` の常駐メモリは、起動直後が 14 MiB、すべての計測を終えた時点の最大値（`VmHWM`）が 28 MiB でした。1 回の計測で 14,970 件を処理し、使用量の記録に漏れはありませんでした。

#### 部品ごと

`blood bench --samples 31` を 3 回続けて実行し、各回の値の中央値を載せています。経路の選択は 12 接続（各 6 行の対応表）を対象にしています。

| 処理 | 中央値 | p95 | ヒープ確保 | バッファコピー |
| --- | ---: | ---: | ---: | ---: |
| 従量課金の許可の判定 | 1.39 µs | 1.90 µs | 0 | 0 |
| 予算の予約と精算 | 88 ns | 105 ns | 0 | 0 |
| クールダウンの遷移 | 23 ns | 28 ns | 0 | 0 |
| モデルの対応の評価 | 226 ns | 311 ns | 0 | 0 |
| 接続の選択（`order`） | 6.44 µs | 8.35 µs | 0 | 0 |
| 接続の選択（`smart`） | 6.66 µs | 9.12 µs | 0 | 0 |
| 接続の選択（`least-used`） | 7.11 µs | 9.02 µs | 0 | 0 |
| リクエストの透過（102 KiB） | 296 µs | 346 µs | 2 | 0 |
| リクエストの変換、Messages → Chat（102 KiB） | 435 µs | 576 µs | 1,028 | 140 |
| リクエストの変換、Messages → Gemini（102 KiB） | 430 µs | 537 µs | 988 | 140 |
| SSE の透過（1,000 イベント、124 KiB） | 0.80 ms | 1.06 ms | 1,016 | 0 |
| SSE の変換、Messages → Chat（同上） | 2.66 ms | 3.67 ms | 8,042 | 0 |
| SSE の変換、Messages → Responses（同上） | 2.51 ms | 3.20 ms | 8,134 | 0 |

ベンチマークのプロセスのピーク RSS は、いずれも 3.2 MiB 以下でした。

## 今の制約

- 1 接続で 1 リクエストだけを処理し、応答ごとに接続を閉じます。`Transfer-Encoding: chunked` のリクエストは受け付けません。
- 意味を変えずに変換できない項目を含むリクエストは、その接続を飛ばします。どの接続でも表せなければ 400 を返します。
- Claude Code のセッション ID（`x-claude-code-session-id`）は、会話の固定にまだ使いません。
- 異常終了すると、直近の約 1 秒分の使用量を失うことがあります。
- モデルの単価は 2026-12-30 時点の公開価格です。長期の割引や地域の割増などは含みません。
- 登録した認証情報を消すコマンドと、監査ログを見るコマンドはまだありません。
