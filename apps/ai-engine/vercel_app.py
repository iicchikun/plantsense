# Vercel entry ([tool.vercel] in pyproject.toml): it needs a module-level app, not a factory
from ai_engine.entrypoints.http.app import create_app

app = create_app()
