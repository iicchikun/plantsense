import hmac


def token_matches(presented: str, expected: str) -> bool:
    """Compare service tokens in constant time."""
    return hmac.compare_digest(presented.encode(), expected.encode())
