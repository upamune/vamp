# PATH に blood がなければ公式インストーラーの既定の場所を使う。
BLOOD ?= $(or $(shell command -v blood 2>/dev/null),$(HOME)/.blood/bin/blood)
FUZZ ?= 30s

.PHONY: all check lint test test-release fuzz build bench clean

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

build:
	mkdir -p build
	$(BLOOD) build -o build/vamp

bench:
	$(BLOOD) bench

clean:
	rm -rf build
