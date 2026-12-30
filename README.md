<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/identity/vamp-dark.svg">
    <img src="docs/brand/identity/vamp-light.svg" alt="vamp" width="200" align="middle">
  </picture>
  <img src="docs/brand/mascot/poses/001.png" alt="赤いスカーフの配達コウモリ" width="112" align="middle">
</p>

**vamp は [Blood 言語](https://github.com/anomalyco/blood) で書いた個人用 LLM ゲートウェイです。** いつものツールから、接続先を変えずに OpenAI・Claude・Gemini のモデルを使い分けられます。

- **API 形式を自動で変換。** OpenAI の Chat Completions にしか対応していないツールでも、Claude の回答をストリーミングで受け取れます。
- **定額枠を優先。** 利用制限にかかると、次のアカウントを試します。定額プランを第一候補にした場合、明示的に許可しない限り従量課金の API には切り替わりません。

## はじめ方

Linux x86-64 に [Blood](https://github.com/anomalyco/blood/tree/v0.0.26#get-started) をインストールします。ここでは、Codex CLI で ChatGPT にログインしたときの認証情報を使います。

```sh
git clone https://github.com/upamune/vamp.git
cd vamp
make build
./build/vamp init
./build/vamp import --vendor codex
```

`import` で `not found` と表示されたら、`./build/vamp login codex --device` でログインしてください。

推論用と管理用に別々のトークンを生成し、vamp を起動します。

```sh
export VAMP_CLIENT_TOKEN="$(openssl rand -hex 32)"
VAMP_ADMIN_TOKEN="$(openssl rand -hex 32)" ./build/vamp serve &
vamp_pid=$!
```

`listens on http://127.0.0.1:8787` と表示されたら、同じターミナルから一度質問してみます。`openai/gpt-5.4` は契約で利用できるモデルに合わせてください。

```sh
curl http://127.0.0.1:8787/v1/chat/completions \
  -H "Authorization: Bearer $VAMP_CLIENT_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"model":"openai/gpt-5.4","messages":[{"role":"user","content":"コウモリはなぜ逆さに眠るの？"}]}'
```

回答が返ったら、OpenAI 互換ツールの接続先を `http://127.0.0.1:8787/v1` に、API キーを `VAMP_CLIENT_TOKEN` の値に設定します。停止するときは `kill "$vamp_pid"` を実行します。

> [!WARNING]
> vamp は実験プロジェクトです。Blood の TLS・暗号実装は未監査のため、ローカル環境だけで使用してください。

[接続設定と性能測定の詳細（Phase 6 時点）](https://github.com/upamune/vamp/blob/5c635ef734f22580e0d950d6270f6fc8ca5edf0d/README.md) · [設計と開発計画](PLAN.md) · [ロゴとマスコット](docs/brand/README.md)
