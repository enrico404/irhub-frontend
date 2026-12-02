.PHONY: install dev test lint build run check

install:
	npm install
	npm run install-hooks

dev:
	npm run dev

test:
	npm test

lint:
	npm run lint

build:
	npm run build

run:
	npm run preview

check:
	npm run check
