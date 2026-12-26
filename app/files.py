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

async def save_evidence(files: list[UploadFile]) -> list[tuple[str,str,int]]:
    if len(files) > MAX_IMAGES:
        raise HTTPException(400, 'Maximum 3 screenshots per report')
    saved = []
    try:
        for f in files:
            content = await f.read(MAX_IMAGE_BYTES + 1)
            if not content or len(content) > MAX_IMAGE_BYTES:
                raise HTTPException(400, 'Each screenshot must be between 1 byte and 5 MB')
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

# ---- Post media: photos (same cleaning as evidence), animated GIFs and MP4 / MOV video ----
MAX_VIDEO_BYTES = 30 * 1024 * 1024
MAX_GIF_PIXELS = 60_000_000  # width * height * frames, guards against decompression bombs
# MP4 boxes that can carry location, device and author details
PRIVATE_BOXES = {b'udta', b'meta', b'uuid'}
CONTAINER_BOXES = {b'moov', b'trak', b'mdia'}

def _scrub_boxes(data: bytearray, start: int, end: int):
    """Turn private boxes into empty 'free' boxes. Sizes stay the same, so the video still plays."""
    pos = start
    while pos + 8 <= end:
        size, kind, head = int.from_bytes(data[pos:pos+4], 'big'), bytes(data[pos+4:pos+8]), 8
        if size == 1:
            size, head = int.from_bytes(data[pos+8:pos+16], 'big'), 16
        elif size == 0:
            size = end - pos
        if size < head or pos + size > end:
            raise HTTPException(400, 'This video file is damaged or not supported')
        if kind in PRIVATE_BOXES:
            data[pos+4:pos+8] = b'free'
            data[pos+head:pos+size] = bytes(size - head)
        elif kind in CONTAINER_BOXES:
            _scrub_boxes(data, pos + head, pos + size)
        pos += size

def _clean_gif(content: bytes) -> bytes:
    with Image.open(io.BytesIO(content)) as image:
        frames = getattr(image, 'n_frames', 1)
        if frames > 300 or image.width * image.height * frames > MAX_GIF_PIXELS:
            raise HTTPException(400, 'This GIF is too large')
        pictures, times = [], []
        for n in range(frames):
            image.seek(n)
            times.append(image.info.get('duration', 100))
            frame = image.convert('RGBA')
            frame.info.clear()
            pictures.append(frame)
    out = io.BytesIO()
    pictures[0].save(out, format='GIF', save_all=True, append_images=pictures[1:], duration=times, loop=0, disposal=2)
    return out.getvalue()

async def save_post_media(uploads: list[UploadFile]) -> list[tuple[str,str,int]]:
    """Up to 3 attachments, at most one of them a video. Returns (storage key, mime type, size)."""
    if len(uploads) > MAX_IMAGES:
        raise HTTPException(400, 'Maximum 3 attachments per post')
    saved, videos = [], 0
    try:
        for f in uploads:
            head = await f.read(12)
            await f.seek(0)
            if head[4:8] == b'ftyp':
                videos += 1
                if videos > 1:
                    raise HTTPException(400, 'Only one video per post')
                data = bytearray(await f.read(MAX_VIDEO_BYTES + 1))
                if len(data) > MAX_VIDEO_BYTES:
                    raise HTTPException(400, 'Video must be 30 MB or smaller')
                _scrub_boxes(data, 0, len(data))
                mime, ext = ('video/quicktime', '.mov') if head[8:12] == b'qt  ' else ('video/mp4', '.mp4')
            elif head[:6] in (b'GIF87a', b'GIF89a'):
                content = await f.read(MAX_IMAGE_BYTES + 1)
                if len(content) > MAX_IMAGE_BYTES:
                    raise HTTPException(400, 'GIF must be 5 MB or smaller')
                try:
                    data = _clean_gif(content)
                except (UnidentifiedImageError, OSError, ValueError, EOFError, Image.DecompressionBombError):
                    raise HTTPException(400, 'Invalid or unsafe GIF')
                mime, ext = 'image/gif', '.gif'
            else:
                saved += await save_evidence([f])
                continue
            key = secrets.token_hex(24) + ext
            (folder() / key).write_bytes(data)
            saved.append((key, mime, len(data)))
        return saved
    except Exception:
        delete_evidence([k for k, _, _ in saved])
        raise
