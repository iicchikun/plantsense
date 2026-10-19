from pathlib import Path
from typing import Final

APP_DIR: Final = Path(__file__).resolve().parents[3]
PROMPTS_DIR: Final = APP_DIR / "prompts"
DIAGNOSE_PROMPT_VERSION: Final = 1


def load_diagnose_prompt(version: int = DIAGNOSE_PROMPT_VERSION) -> str:
    return (PROMPTS_DIR / f"diagnose.system.v{version}.md").read_text(encoding="utf-8").strip()
