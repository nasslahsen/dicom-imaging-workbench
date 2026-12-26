# Native workflow (Docker users only need `docker compose up --build`).
# Requires Python ≥ 3.11 and Node ≥ 20.

VENV := backend/.venv
PY   := $(VENV)/bin/python

.PHONY: install run dev test lint check-samples renders images pictures browser clean

install:            ## create the Python venv and install both sides
	python3 -m venv $(VENV)
	$(PY) -m pip install -e "backend[dev]"
	cd frontend && npm ci

run:                ## build the web client and serve everything on http://localhost:8000
	cd frontend && npm run build
	cd backend && .venv/bin/uvicorn app.main:app --port 8000

dev:                ## API with auto-reload on :8000 + Vite dev server on :5173
	cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000 & \
	cd frontend && npm run dev

test:               ## backend test suite
	cd backend && .venv/bin/pytest -q

lint:               ## all static checks run by CI
	cd backend && .venv/bin/ruff check . && .venv/bin/mypy app tests scripts
	cd frontend && npm run lint && npm run typecheck && npx prettier --check src

check-samples:      ## fail if a bundled DICOM file contains identifying data
	cd backend && .venv/bin/python -m app.core.deid

renders:            ## regenerate the 3-D pictures of the home page (needs `make run` in another terminal)
	cd frontend && node scripts/renders.mjs http://localhost:8000

images:             ## regenerate docs/images/ (figures, screenshots, demo GIF) from a real run
	cd frontend && npm run build
	cd backend && .venv/bin/python -m scripts.make_images

pictures:             ## regenerate the still pictures of the README (needs `make run` in another terminal)
	cd backend && .venv/bin/python -m scripts.readme_pictures

browser:            ## static version that runs in the visitor's browser, in frontend/dist-browser/
	cd backend && .venv/bin/python -m scripts.make_browser

clean:
	rm -rf $(VENV) frontend/node_modules frontend/dist frontend/dist-browser
