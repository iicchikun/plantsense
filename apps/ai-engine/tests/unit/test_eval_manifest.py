from evals.manifest import load_cases, load_photos


def test_every_case_parses_and_uses_registered_photos() -> None:
    photos = load_photos()
    cases = load_cases()
    assert len(cases) >= 9
    for case in cases:
        assert set(case.photos) <= photos.keys(), case.id


def test_every_photo_is_downloadable_or_derived() -> None:
    for name, photo in load_photos().items():
        if photo.derived_from is None:
            assert photo.url, name
            assert photo.sha256, name
            assert photo.license, name
        else:
            assert photo.derived_from in load_photos(), name
