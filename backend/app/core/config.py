"""Runtime configuration. Every path defaults to a location inside the repository,
so the native (`uvicorn`) and Docker runs use the same folders."""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="WORKBENCH_")

    app_name: str = "DICOM Workbench"
    samples_dir: Path = REPO_ROOT / "data"
    data_dir: Path = REPO_ROOT / "data"
    static_dir: Path = REPO_ROOT / "frontend" / "dist"
    max_upload_mb: int = 1024
    volume_cache_size: int = 20  # series kept decoded; the bundled ones take about 0.9 GB
    result_cache_size: int = 64

    @property
    def uploads_dir(self) -> Path:
        return self.data_dir / "uploads"


settings = Settings()
