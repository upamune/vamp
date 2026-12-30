# PATH に blood がなければ公式インストーラーの既定の場所を使う。
BLOOD ?= $(or $(shell command -v blood 2>/dev/null),$(HOME)/.blood/bin/blood)
FUZZ ?= 30s

.NOTPARALLEL:

.PHONY: ui all check lint test test-release fuzz build bench clean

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

ui:
	mkdir -p build/assets
	cp ui/runtime/blood-*.min.js ui/vamp.css docs/brand/identity/vamp-light.svg docs/brand/identity/vamp-dark.svg docs/brand/pixel/loops/idle.gif build/assets/
	$(BLOOD) build vamp_ui.bw_call -o build/assets/vamp_ui.wasm --emit cdylib --target wasm32-unknown-unknown --opt z --lto full

build: ui
	$(BLOOD) build vamp.main -o build/vamp

bench:
	$(BLOOD) bench

clean:
	rm -rf build
