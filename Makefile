# PATH に blood がなければ公式インストーラーの既定の場所を使う。
BLOOD ?= $(or $(shell command -v blood 2>/dev/null),$(HOME)/.blood/bin/blood)
FUZZ ?= 30s

.NOTPARALLEL:

.PHONY: ui all check lint test test-release fuzz build bench bench-loopback clean

all: check lint test test-release build

check:
	$(BLOOD) check

lint:
	$(BLOOD) lint

test:
	$(BLOOD) test

test-release:
	$(BLOOD) test --release

# 例: make fuzz FUZZ=200
fuzz:
	$(BLOOD) test --fuzz $(FUZZ)

UI_ICONS := anthropic claude codex deepseek fireworks gemini kimi ollama openai qwen routerplus zai \
            nav-bar nav-base nav-bolt nav-code nav-cube nav-grid nav-key nav-layers nav-left nav-menu nav-passkey nav-more nav-plus nav-power nav-refresh nav-right nav-review nav-route

ui: $(addprefix ui/icons/,$(addsuffix .svg,$(UI_ICONS)))
	mkdir -p build/assets
	cp ui/vendor/basecoat.min.css ui/vendor/LICENSE-* $(filter ui/icons/%.svg,$^) docs/brand/identity/mark.svg docs/brand/identity/pixel.svg build/assets/
	cp ui/runtime/blood-*.min.js ui/runtime/passkey.js ui/vamp.css ui/route*.svg docs/brand/identity/vamp-light.svg docs/brand/identity/vamp-dark.svg docs/brand/pixel/loops/idle.gif build/assets/
	$(BLOOD) build vamp_ui.bw_call -o build/assets/vamp_ui.wasm --emit cdylib --target wasm32-unknown-unknown --opt z --lto full

build: ui
	$(BLOOD) build vamp.main -o build/vamp

bench:
	$(BLOOD) bench

bench-loopback:
	@set -e; for run in 1 2 3 4 5; do \
		echo "Loopback $$run/5"; \
		BLOOD_NO_VERDICT_CACHE=1 VAMP_BENCH_LOOPBACK=1 $(BLOOD) test --release --timeout 120 --show-output -k 'loopback first event'; \
	done

clean:
	rm -rf build

.PHONY: website
website:
	mkdir -p build/website/ja build/website/assets
	cp ui/icons/deepseek.svg ui/icons/routerplus.svg ui/icons/fireworks.svg ui/vendor/LICENSE-Lobe-Icons.txt build/website/assets/
	cp website/index.html website/site.css website/diagram.js website/night.svg website/social.png website/dashboard.png build/website/
	rm -f build/website/ja/social.png
	cp website/redirect.html build/website/ja/index.html
	cp docs/brand/identity/mark.svg docs/brand/identity/pixel.svg docs/brand/identity/vamp-dark.svg build/website/assets/
	cp docs/brand/mascot/poses/021.png build/website/assets/courier.png
	cp docs/brand/mascot/coding.webp docs/brand/mascot/typing.webp docs/brand/mascot/waiting.webp build/website/assets/
	cp docs/brand/router/router-*.webp build/website/assets/
