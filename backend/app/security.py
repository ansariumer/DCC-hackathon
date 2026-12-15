"""Fernet AES-128 encryption helpers for protecting citizen vault metadata at rest."""

from __future__ import annotations

import json
import os
import re
from typing import Any

from cryptography.fernet import Fernet, InvalidToken
from pydantic import BaseModel

_RUNTIME_FERNET_KEY: bytes | None = None
_AADHAAR_PATTERN = re.compile(r"\b(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})\b")


def get_fernet_key() -> bytes:
    """Return FERNET_KEY from environment, or auto-generate a process-stable key."""
    global _RUNTIME_FERNET_KEY

    env_key = os.getenv("FERNET_KEY", "").strip()
    if env_key:
        key_bytes = env_key.encode("utf-8")
        # Validate format immediately so misconfigured env keys fail loudly.
        Fernet(key_bytes)
        return key_bytes

    if _RUNTIME_FERNET_KEY is None:
        _RUNTIME_FERNET_KEY = Fernet.generate_key()
    return _RUNTIME_FERNET_KEY


def _build_fernet(key: bytes | str | None = None) -> Fernet:
    if key is None:
        return Fernet(get_fernet_key())
    key_bytes = key.encode("utf-8") if isinstance(key, str) else key
    return Fernet(key_bytes)


def mask_aadhaar(text: str) -> str:
    """Mask 12-digit Aadhaar numbers as XXXX-XXXX-1234 before storage or logging."""
    return _AADHAAR_PATTERN.sub(r"XXXX-XXXX-\3", text)


def encrypt_payload(
    payload: dict[str, Any] | list[Any] | str | BaseModel,
    key: bytes | str | None = None,
) -> str:
    """Encrypt a JSON-serializable payload or Pydantic model with Fernet AES-128."""
    data = payload.model_dump() if isinstance(payload, BaseModel) else payload
    serialized = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    token = _build_fernet(key).encrypt(serialized.encode("utf-8"))
    return token.decode("utf-8")


def decrypt_payload(
    token: str,
    key: bytes | str | None = None,
) -> Any:
    """Decrypt a Fernet token back into its original Python payload."""
    try:
        plaintext = _build_fernet(key).decrypt(token.encode("utf-8"))
    except InvalidToken as exc:
        raise ValueError("Invalid Fernet token or encryption key mismatch") from exc
    return json.loads(plaintext.decode("utf-8"))
