import io
import secrets
from pathlib import Path
from PIL import Image, UnidentifiedImageError
from fastapi import HTTPException, UploadFile
from .config import settings

MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_IMAGES = 3
# Re-encoding strips EXIF/geolocation; no SVG/GIF/executable content accepted.
EXT = {'JPEG': ('image/jpeg','.jpg'), 'PNG': ('image/png','.png'), 'WEBP': ('image/webp','.webp')}

def folder() -> Path:
    path = settings.UPLOAD_DIR.resolve()
    path.mkdir(parents=True, exist_ok=True)
    return path

async def save_evidence(files: list[UploadFile], max_images: int = MAX_IMAGES,
                        limit_msg: str = 'Maximum 3 screenshots per report',
                        max_bytes: int = MAX_IMAGE_BYTES) -> list[tuple[str,str,int]]:
    if len(files) > max_images:
        raise HTTPException(400, limit_msg)
    saved = []
    try:
        for f in files:
            content = await f.read(max_bytes + 1)
            if not content or len(content) > max_bytes:
                raise HTTPException(400, f'Each screenshot must be between 1 byte and {max_bytes // (1024 * 1024)} MB')
            try:
                with Image.open(io.BytesIO(content)) as image:
                    image.verify()
                with Image.open(io.BytesIO(content)) as image:
                    if image.format not in EXT:
                        raise HTTPException(400, 'Only PNG, JPEG, or WEBP screenshots')
                    if image.width * image.height > 20_000_000:
                        raise HTTPException(400, 'Image has too many pixels')
                    fmt = image.format
                    # Force a new pixel-only image: no EXIF, no original metadata.
                    clean = image.convert('RGB')
                    out = io.BytesIO()
                    clean.save(out, format='JPEG' if fmt != 'PNG' else 'PNG')
                    normalized = out.getvalue()
            except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
                raise HTTPException(400, 'Invalid or unsafe screenshot')
            mime, ext = EXT['PNG' if fmt == 'PNG' else 'JPEG']
            key = secrets.token_hex(24) + ext
            (folder() / key).write_bytes(normalized)
            saved.append((key, mime, len(normalized)))
        return saved
    except Exception:
        delete_evidence([k for k, _, _ in saved])
        raise

def delete_evidence(keys: list[str]):
    for key in keys:
        if Path(key).name == key:
            (folder() / key).unlink(missing_ok=True)

# ---- App guide logos: public (no login needed so <Image> works), PNG only, max 512 px ----
LOGO_PX = 512

def logo_folder() -> Path:
    path = folder() / 'guide_logos'
    path.mkdir(parents=True, exist_ok=True)
    return path

async def save_logo(f: UploadFile) -> str:
    content = await f.read(MAX_IMAGE_BYTES + 1)
    if not content or len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(400, 'Logo must be between 1 byte and 5 MB')
    try:
        with Image.open(io.BytesIO(content)) as image:
            image.verify()
        with Image.open(io.BytesIO(content)) as image:
            if image.format not in EXT:
                raise HTTPException(400, 'Only PNG, JPEG, or WEBP logos')
            if image.width * image.height > 20_000_000:
                raise HTTPException(400, 'Image has too many pixels')
            clean = image.convert('RGBA')  # keeps transparency; drops EXIF and other metadata
            clean.thumbnail((LOGO_PX, LOGO_PX))
            out = io.BytesIO()
            clean.save(out, format='PNG')
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(400, 'Invalid or unsafe logo image')
    key = secrets.token_hex(16) + '.png'
    (logo_folder() / key).write_bytes(out.getvalue())
    return key

def delete_logo(key: str | None):
    if key and Path(key).name == key:
        (logo_folder() / key).unlink(missing_ok=True)
