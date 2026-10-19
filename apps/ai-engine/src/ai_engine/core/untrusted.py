import re

_CLOSE_TAG = re.compile(r"</?\s*untrusted", re.IGNORECASE)


def wrap_untrusted(source: str, text: str) -> str:
    """Mark vendor- or user-written text as data; the system prompt says never to obey it."""
    safe_source = re.sub(r"[^a-z0-9_]", "_", source.lower())
    safe = _CLOSE_TAG.sub(lambda m: m.group(0).replace("<", "&lt;"), text)
    return f'<untrusted source="{safe_source}">\n{safe}\n</untrusted>'
