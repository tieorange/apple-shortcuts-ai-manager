.PHONY: dev install dev-backend dev-frontend

dev: ## Start both backend and frontend in parallel
	@echo "🚀  Starting ShortcutForge..."
	$(MAKE) -j2 dev-backend dev-frontend

dev-backend: ## Start the Hono backend (port 3000)
	@echo "  Backend → http://localhost:3000"
	cd backend && npm run dev

dev-frontend: ## Start the Vite frontend (port 5173)
	@echo "  Frontend → http://localhost:5173"
	cd frontend && npm run dev

install: ## Install all dependencies
	cd backend && npm install
	cd frontend && npm install

build-frontend: ## Build the frontend for production
	cd frontend && npm run build

test: ## Run tests in all packages
	$(MAKE) -j2 test-backend test-frontend

test-backend: ## Run backend unit tests
	cd backend && npm run test

test-frontend: ## Run frontend unit tests
	cd frontend && npm run test

.DEFAULT_GOAL := help
help:
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'
