"""Verify the user's bearer token with this project's Supabase Auth server."""
import os
import secrets
from urllib.parse import urlsplit
from uuid import UUID

import httpx


async def authorized(header: str) -> bool:
    origin = os.getenv('SUPABASE_URL', '').rstrip('/')
    publishable = os.getenv('SUPABASE_PUBLISHABLE_KEY', '')
    if not (origin or publishable):
        # Existing single-user deployments only. No static-token fallback in cloud mode.
        secret = os.getenv('APP_TOKEN', '')
        return len(secret) >= 32 and secrets.compare_digest(header.encode(), ('Bearer ' + secret).encode())
    url = urlsplit(origin)
    if (url.scheme != 'https' or not url.hostname or url.path or url.query or url.fragment
            or not publishable.startswith('sb_publishable_') or not header.startswith('Bearer ')
            or not 7 < len(header) <= 8192):
        return False
    try:
        async with httpx.AsyncClient(timeout=5, follow_redirects=False) as client:
            response = await client.get(origin + '/auth/v1/user', headers={
                'apikey': publishable, 'Authorization': header,
            })
        if response.status_code != 200:
            return False
        user = response.json()
        return bool(UUID(user['id']) and user.get('email_confirmed_at') and not user.get('is_anonymous'))
    except (httpx.HTTPError, ValueError, KeyError, TypeError, AttributeError):
        return False
