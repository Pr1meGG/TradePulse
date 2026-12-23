"""Password hashing with the standard library's scrypt."""

import asyncio
import base64
import hashlib
import hmac
import secrets
import unicodedata

N, R, P = 2**16, 8, 2  # OWASP's 64 MB setting.
MIN_LENGTH = 12
MAX_LENGTH = 128

# Each hash takes 64 MB, so a burst of sign-ins must wait its turn.
_turns = asyncio.Semaphore(2)


def _digest(password: str, salt: bytes, n: int, r: int, p: int) -> bytes:
    # The same accented letter can be typed as one character or two.
    text = unicodedata.normalize("NFKC", password).encode("utf-8", "surrogatepass")
    return hashlib.scrypt(text, salt=salt, n=n, r=r, p=p, maxmem=256 * n * r, dklen=32)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    parts = (base64.b64encode(raw).decode() for raw in (salt, _digest(password, salt, N, R, P)))
    return "$".join(["scrypt", str(N), str(R), str(P), *parts])


def password_matches(password: str, stored: str) -> bool:
    _, n, r, p, salt, digest = stored.split("$")
    found = _digest(password, base64.b64decode(salt), int(n), int(r), int(p))
    return hmac.compare_digest(found, base64.b64decode(digest))


# Checked when the login ID is unknown, so that answer takes as long as a wrong password.
NOBODY = "$".join(["scrypt", str(N), str(R), str(P), "A" * 22 + "==", "A" * 43 + "="])


async def check_password(password: str, stored: str) -> bool:
    async with _turns:
        return await asyncio.to_thread(password_matches, password, stored)


def password_problem(password: str, login_id: str) -> str | None:
    """Why this password is too weak, or None."""
    if len(password) < MIN_LENGTH:
        return f"Use at least {MIN_LENGTH} characters."
    if len(password) > MAX_LENGTH:
        return f"Use at most {MAX_LENGTH} characters."
    if login_id.lower() in password.lower():
        return "Leave the login ID out of the password."
    if len(set(password)) < 6:
        return "Use more different characters."
    return None
