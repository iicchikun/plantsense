import base64

from diagnosis_contract import EncodedPhoto


def photo_bytes(photo: EncodedPhoto) -> bytes:
    """Raw image bytes for vendors that take multipart uploads."""
    return base64.b64decode(photo.data, validate=True)
