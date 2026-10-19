from ai_engine.core.tokens import token_matches


def test_matching_tokens() -> None:
    assert token_matches("abc", "abc")


def test_mismatched_tokens() -> None:
    assert not token_matches("abc", "abd")
    assert not token_matches("", "abc")
