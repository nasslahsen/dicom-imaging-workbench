"""The API without a server: the same routes, called from JavaScript through Pyodide.

The page runs this module in a Web Worker. Bundled series arrive as packs (`app.core.pack`)
when a request first needs them; only the last few stay decoded.
"""

from __future__ import annotations

import json
import sys
from collections.abc import Callable
from typing import Any

from fastapi import FastAPI

from app.api.routes import router
from app.core import pack
from app.core.config import settings
from app.core.studies import store


async def _direct(func: Callable[..., Any], *args: Any, **kwargs: Any) -> Any:
    return func(*args, **kwargs)


def _without_threads() -> None:
    """WebAssembly has no threads: call what FastAPI would send to its threadpool directly."""
    for name, module in list(sys.modules.items()):
        if name.startswith(("fastapi", "starlette")) and hasattr(module, "run_in_threadpool"):
            module.run_in_threadpool = _direct  # type: ignore[attr-defined]


def create() -> FastAPI:
    _without_threads()
    settings.uploads_dir.mkdir(parents=True, exist_ok=True)
    api = FastAPI()
    api.include_router(router)
    return api


def is_missing(study_id: str) -> bool:
    """Whether a bundled series must be handed over with `add_sample` first."""
    return store.is_sample(study_id) and not store.is_loaded(study_id)


def add_sample(study_id: str, data: bytes) -> None:
    folder = settings.samples_dir / study_id
    folder.mkdir(parents=True, exist_ok=True)
    for i, content in enumerate(pack.unpack(data)):
        (folder / f"{i:04d}.dcm").write_bytes(content)
    store.volume(study_id)
    for path in sorted(folder.glob("*.dcm"))[1:]:  # the first one keeps the header
        path.unlink()


def preload(infos: str) -> None:
    store.preload(json.loads(infos))


async def call(api: FastAPI, method: str, target: str, content_type: str, body: Any
               ) -> tuple[int, str, bytes]:
    """Send one request to the API; return its status, content type and body.

    `body` may be a JavaScript array, which Pyodide wraps in an object with `to_bytes`.
    """
    body = body.to_bytes() if hasattr(body, "to_bytes") else body
    path, _, query = target.partition("?")
    scope = {
        "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "scheme": "http",
        "method": method, "path": path, "raw_path": path.encode(), "root_path": "",
        "query_string": query.encode(), "server": ("browser", 80), "client": ("browser", 0),
        "headers": [(b"content-type", content_type.encode()),
                    (b"content-length", str(len(body)).encode())],
    }
    status, kind, chunks = 500, "", []
    sent = False

    async def receive() -> dict[str, Any]:
        nonlocal sent
        if sent:
            return {"type": "http.disconnect"}
        sent = True
        return {"type": "http.request", "body": body, "more_body": False}

    async def send(message: Any) -> None:
        nonlocal status, kind
        if message["type"] == "http.response.start":
            status = message["status"]
            kind = dict(message["headers"]).get(b"content-type", b"").decode()
        else:
            chunks.append(message.get("body", b""))

    await api(scope, receive, send)
    return status, kind, b"".join(chunks)
