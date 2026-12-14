.PHONY: build up down logs restart clean help

build:
	docker compose up --build -d

up:
	docker compose up -d

down:
	docker compose down

logs:
	docker compose logs -f

restart: down up

clean:
	docker compose down -v --remove-orphans

help:
	@echo "Available commands: make build | up | down | logs | restart | clean"
