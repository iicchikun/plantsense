import base64
import io
from pathlib import Path
from typing import Final

from PIL import Image, ImageOps

from diagnosis_contract import EncodedPhoto, PhotoMediaType

# Mirrors apps/web resize-photo.ts: long edge 1280 px, JPEG 0.85, no EXIF
MAX_EDGE_PX: Final = 1280
JPEG_QUALITY: Final = 85
BLUR_EDGE_PX: Final = 160


def _browser_ready(path: Path) -> Image.Image:
    with Image.open(path) as opened:
        img = ImageOps.exif_transpose(opened).convert("RGB")
    img.thumbnail((MAX_EDGE_PX, MAX_EDGE_PX))
    return img


def encode_photo(path: Path) -> EncodedPhoto:
    """The photo exactly as the web app would upload it."""
    buffer = io.BytesIO()
    _browser_ready(path).save(buffer, format="JPEG", quality=JPEG_QUALITY)
    data = base64.b64encode(buffer.getvalue()).decode("ascii")
    return EncodedPhoto(media_type=PhotoMediaType.image_jpeg, data=data)


def blur(source: Path, target: Path) -> None:
    """A badly out-of-focus copy: shrink hard, then scale back up."""
    img = _browser_ready(source)
    small = img.copy()
    small.thumbnail((BLUR_EDGE_PX, BLUR_EDGE_PX))
    # Pillow leaves resize's return type partly untyped
    blurred = small.resize(img.size, Image.Resampling.BILINEAR)  # pyright: ignore[reportUnknownMemberType]
    blurred.save(target, format="JPEG", quality=JPEG_QUALITY)
