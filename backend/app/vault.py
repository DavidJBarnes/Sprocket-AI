from cryptography.fernet import Fernet, InvalidToken

from app.config import settings


class VaultError(RuntimeError):
    pass


def _fernet() -> Fernet:
    key = settings.sprocket_secret_key
    if not key:
        raise VaultError("SPROCKET_SECRET_KEY is not set")
    try:
        return Fernet(key.encode() if isinstance(key, str) else key)
    except Exception as e:
        raise VaultError(f"Invalid SPROCKET_SECRET_KEY: {e}") from e


def encrypt(plaintext: str) -> str:
    return _fernet().encrypt(plaintext.encode()).decode()


def decrypt(ciphertext: str) -> str:
    try:
        return _fernet().decrypt(ciphertext.encode()).decode()
    except InvalidToken as e:
        raise VaultError("Could not decrypt credential — wrong key?") from e
