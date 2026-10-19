import hashlib
from pathlib import Path

import httpx

from evals.manifest import PHOTO_DIR, Photo, load_photos
from evals.photos import blur

USER_AGENT = "PlantSense-eval/0.1 (https://github.com/iicchikun/plantsense)"


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _fetch(client: httpx.Client, name: str, photo: Photo) -> str:
    target = PHOTO_DIR / name
    if target.exists() and _sha256(target) == photo.sha256:
        return "ok"
    if photo.url is None:
        raise ValueError(f"{name} has no url")
    res = client.get(photo.url)
    res.raise_for_status()
    target.write_bytes(res.content)
    if _sha256(target) != photo.sha256:
        target.unlink()
        raise ValueError(f"{name}: checksum mismatch, the source file changed")
    return "downloaded"


def main() -> None:
    PHOTO_DIR.mkdir(parents=True, exist_ok=True)
    photos = load_photos()
    with httpx.Client(
        headers={"user-agent": USER_AGENT}, timeout=30, follow_redirects=True
    ) as client:
        for name, photo in photos.items():
            if photo.derived_from is None:
                print(f"{name}: {_fetch(client, name, photo)}")
    for name, photo in photos.items():
        if photo.derived_from is not None:
            blur(PHOTO_DIR / photo.derived_from, PHOTO_DIR / name)
            print(f"{name}: derived from {photo.derived_from}")


if __name__ == "__main__":
    main()
