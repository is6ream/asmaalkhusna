import hashlib

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse


def media_routes(files) -> APIRouter:
    router = APIRouter(prefix="/media/lessons", tags=["lesson media"])

    @router.get("/{sha256}", response_class=FileResponse, operation_id="downloadLessonMedia")
    def download(sha256: str):
        record = files.get(sha256)
        if record is None:
            raise HTTPException(404, "Lesson media not found")
        item, path = record
        try:
            with path.open("rb") as stream:
                actual = hashlib.file_digest(stream, "sha256").hexdigest()
        except OSError:
            raise HTTPException(404, "Lesson media not available") from None
        if actual != sha256:
            raise HTTPException(404, "Lesson media not available")
        headers = {"Cache-Control": "public, max-age=31536000, immutable", "ETag": f'"{sha256}"'}
        return FileResponse(path, media_type=item["mimeType"], headers=headers)

    return router
