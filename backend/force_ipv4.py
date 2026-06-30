from __future__ import annotations

import os
import socket
from typing import Any


_PATCHED = False
_ORIGINAL_GETADDRINFO = socket.getaddrinfo


def _env_enabled(name: str, default: str = "true") -> bool:
    value = os.getenv(name, default).strip().lower()
    return value in {"1", "true", "yes", "on"}


def enable_ipv4_only() -> None:
    global _PATCHED
    if _PATCHED:
        return
    if not _env_enabled("FORCE_IPV4_ONLY", "true"):
        return

    def _ipv4_only_getaddrinfo(
        host: str,
        port: Any,
        family: int = 0,
        type: int = 0,
        proto: int = 0,
        flags: int = 0,
    ) -> list[tuple[Any, ...]]:
        forced_family = socket.AF_INET if family in (0, socket.AF_UNSPEC) else family
        return _ORIGINAL_GETADDRINFO(host, port, forced_family, type, proto, flags)

    socket.getaddrinfo = _ipv4_only_getaddrinfo
    _PATCHED = True
