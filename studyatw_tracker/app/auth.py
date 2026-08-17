"""Shared-secret auth for server-to-server calls (the CRM).

Chunk 36c — every endpoint here was open by default, including the ones that write
data. Mirrors the CRM's own header convention (Authorization: Bearer <key>, or
X-Api-Key) so both sides agree on one convention rather than inventing a second one.
Returns 503 (not a silent 401) if TRACKER_API_KEY isn't set at all -- surfaces a
mis-deployed service immediately instead of just rejecting every request forever.
"""
import os
from fastapi import Header, HTTPException


def require_api_key(
    authorization: str | None = Header(default=None),
    x_api_key: str | None = Header(default=None),
):
    expected = os.environ.get("TRACKER_API_KEY")
    if not expected:
        raise HTTPException(503, "This service is not configured")

    key = x_api_key
    if not key and authorization and authorization.lower().startswith("bearer "):
        key = authorization[7:]

    if not key or key != expected:
        raise HTTPException(401, "Invalid or missing API key")
