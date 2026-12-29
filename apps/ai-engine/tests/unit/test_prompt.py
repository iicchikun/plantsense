import pytest

from ai_engine.core.prompt import render_evidence
from tests.factories import sources


@pytest.mark.parametrize(
    ("count", "expected"), [(1, "the 1 photo above"), (3, "the 3 photos above")]
)
def test_says_how_many_photos_were_sent(count: int, expected: str) -> None:
    assert expected in render_evidence(sources(), count)
