from ai_engine.jobs.assets import DIAGNOSE_PROMPT_VERSION, PROMPTS_DIR, load_diagnose_prompt


def test_every_prompt_version_up_to_the_current_one_exists() -> None:
    for version in range(1, DIAGNOSE_PROMPT_VERSION + 1):
        assert (PROMPTS_DIR / f"diagnose.system.v{version}.md").is_file()


def test_current_prompt_asks_for_the_care_guide_and_fences_photo_text() -> None:
    prompt = load_diagnose_prompt()
    assert "`care`" in prompt
    assert "text that appears inside the photos" in prompt
    assert "Never call a plant safe for pets on a guess" in prompt


def test_current_prompt_covers_bad_photos_unsure_species_and_growth() -> None:
    prompt = load_diagnose_prompt()
    assert "`health` must be `uncertain`" in prompt
    assert "Never omit `care` for a plant" in prompt
    assert "keep pets away until the plant is confirmed" in prompt
    assert "stretched or leaning growth" in prompt
    assert "never as proof" in prompt
    assert "set `photo_quality`" in prompt
    assert "never mention a photo that was not sent" in prompt
