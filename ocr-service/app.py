"""GOV OCR service: reads scanned PDFs and photos with OpenOCR and returns plain text in reading order.

POST /ocr   header  x-ocr-key: <OCR_KEY>   body {"file": "<base64>", "kind": "pdf" | "image"}
returns     {"text": "..."}
Runs on CPU. The GOV API calls it only when a PDF has no selectable text or a photo is uploaded.
"""
import base64
import hmac
import io
import os
import tempfile

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel

KEY = os.environ.get("OCR_KEY", "")
MAX_BYTES = int(os.environ.get("OCR_MAX_BYTES", str(12 * 1024 * 1024)))
MAX_PAGES = int(os.environ.get("OCR_MAX_PAGES", "20"))
app = FastAPI(title="GOV OCR")
_engine = None


def engine():
    global _engine
    if _engine is None:
        from openocr import OpenOCRv2  # models download on first use, then are cached
        _engine = OpenOCRv2(task="ocr", mode=os.environ.get("OCR_MODE", "mobile"))
    return _engine


class Req(BaseModel):
    file: str
    kind: str = "image"


def read_image(path: str) -> str:
    result = engine()(image_path=path)
    if isinstance(result, list):  # a folder-style result; we only ever send one image
        result = result[0]
    return (result or {}).get("text", "") if isinstance(result, dict) else str(result or "")


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/ocr")
def ocr(req: Req, x_ocr_key: str = Header(default="")):
    if not KEY or not hmac.compare_digest(x_ocr_key, KEY):
        raise HTTPException(401, "Not allowed")
    try:
        raw = base64.b64decode(req.file, validate=False)
    except Exception:
        raise HTTPException(400, "The file is not valid base64")
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, "The file is too large")
    pages = []
    with tempfile.TemporaryDirectory() as tmp:
        if req.kind == "pdf":
            import pypdfium2 as pdfium
            pdf = pdfium.PdfDocument(io.BytesIO(raw))
            for i in range(min(len(pdf), MAX_PAGES)):
                path = os.path.join(tmp, f"p{i}.jpg")
                pdf[i].render(scale=2.2).to_pil().convert("RGB").save(path, quality=90)  # about 160 dpi
                pages.append(path)
        else:
            path = os.path.join(tmp, "image.jpg")
            from PIL import Image
            Image.open(io.BytesIO(raw)).convert("RGB").save(path, quality=92)
            pages.append(path)
        text = "\n".join(read_image(p) for p in pages)
    return {"text": text}
