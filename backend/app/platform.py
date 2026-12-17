"""Owner-only console and user policy endpoints. Never return Supabase secrets."""
import os
import time
from collections import defaultdict, deque
from pathlib import Path
from typing import Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import FileResponse, RedirectResponse
from pydantic import BaseModel, ConfigDict, Field, SecretStr

router = APIRouter()
ROOT = Path(__file__).resolve().parents[2] / 'admin-dist'
COOKIE = '__Host-filler'
windows = defaultdict(deque)


def managed():
    return os.getenv('PLATFORM_MODE') == 'managed'


def throttle(ip, family, limit):
    now = time.monotonic()
    if len(windows) > 5000:
        for key in list(windows):
            if not windows[key] or windows[key][-1] < now-60:
                del windows[key]
    bucket = windows[ip, family]
    while bucket and bucket[0] < now-60:
        bucket.popleft()
    if len(bucket) >= limit:
        return False
    bucket.append(now)
    return True


async def remote(path, body=None, token=None, *, service=False, method='POST'):
    origin = os.getenv('SUPABASE_URL', '').rstrip('/')
    key = os.getenv('SUPABASE_SECRET_KEY' if service else 'SUPABASE_PUBLISHABLE_KEY', '')
    if not origin.startswith('https://') or not key or not managed():
        raise HTTPException(503, 'Managed service not configured')
    headers = {'apikey': key}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    try:
        async with httpx.AsyncClient(timeout=8, follow_redirects=False) as client:
            r = await client.request(method, origin + path, headers=headers, json=body)
        if r.status_code >= 400:
            status = r.status_code if r.status_code in (401, 403, 429) else 400 if r.status_code < 500 else 503
            raise HTTPException(status, 'Request declined by account service')
        return r.json() if r.content else {}
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, 'Account service unavailable') from None


async def context(token, owner=False):
    if not token or len(token)>8192:
        raise HTTPException(401, 'Sign in required')
    data = await remote('/rest/v1/rpc/platform_context', {}, token)
    if not data.get('uid') or owner and data.get('owner') is not True:
        raise HTTPException(403, 'Owner access required')
    return data


async def log(kind, uid=None, required=False):
    try:
        return await remote('/rest/v1/rpc/platform_log', {'kind':kind, 'member':uid}, service=True)
    except HTTPException:
        if required:
            raise
        return False


async def admin(token, op, target=None, payload=None):
    return await remote('/rest/v1/rpc/platform_admin',
                        {'op':op,'target_user':target,'payload':payload}, token)


class Strict(BaseModel):
    model_config = ConfigDict(extra='forbid')


class Address(Strict):
    email: str = Field(pattern=r'^[^\s@]+@[^\s@]+\.[^\s@]+$', max_length=254)


class Login(Address):
    password: SecretStr = Field(min_length=1,max_length=256)


class Change(Strict):
    password: SecretStr = Field(min_length=12,max_length=256)


class Settings(Strict):
    provider: Literal['openai','gemini']
    model: str = Field(pattern=r'^[a-zA-Z0-9._-]{1,80}$')
    daily: int = Field(ge=0,le=1000)
    ai: bool
    automatic: bool
    google: bool
    custom: bool
    drafts: bool
    announcement: str = Field(max_length=300)


@router.get('/login')
async def login_page():
    return FileResponse(ROOT/'login.html')


@router.get('/login.js')
async def login_script():
    return FileResponse(ROOT/'login.js',media_type='text/javascript')


@router.get('/style.css')
@router.get('/admin/style.css')
async def login_style():
    return FileResponse(ROOT/'style.css',media_type='text/css')


@router.post('/login')
async def login(form: Login, response: Response):
    try:
        result = await remote('/auth/v1/token?grant_type=password',
                              {'email':form.email,'password':form.password.get_secret_value()})
        token = result.get('access_token')
        await context(token,owner=True)
        await admin(token,'owner_login')
    except HTTPException as exc:
        await log('owner_denied')
        raise HTTPException(503 if exc.status_code==503 else 403,'Owner sign-in failed') from None
    response.set_cookie(COOKIE,token,secure=True,httponly=True,samesite='strict',path='/',
                        max_age=min(1800,result.get('expires_in',1800)))
    return {'ok':True}


@router.get('/admin')
async def console(request:Request):
    if not request.cookies.get(COOKIE):
        return RedirectResponse('/login')
    return FileResponse(ROOT/'index.html')


@router.get('/admin/app.js')
async def bundle():
    return FileResponse(ROOT/'app.js',media_type='text/javascript')


@router.get('/admin/data')
async def overview(request:Request):
    return await admin(request.state.token,'overview')


@router.post('/admin/invite')
async def invite(form:Address,request:Request):
    invited = await remote('/auth/v1/invite',{'email':form.email},service=True)
    return await admin(request.state.token,'invite',str(UUID(invited['id'])))


@router.post('/admin/users/{uid}/{op}')
async def manage(uid:UUID, op:Literal['activate','suspend','revoke','reset'], request:Request):
    token = request.state.token
    if op=='reset':
        data = await admin(token,'overview')
        email = next((u['email'] for u in data['users'] if u['id']==str(uid)), None)
        if not email:
            raise HTTPException(404,'Member not found')
        await remote('/auth/v1/recover',{'email':email})
    return await admin(token,op,str(uid))


@router.post('/admin/settings')
async def settings(form:Settings,request:Request):
    return await admin(request.state.token,'settings',payload=form.model_dump())


@router.post('/admin/password')
async def change_password(form:Change,request:Request):
    await remote('/auth/v1/user',{'password':form.password.get_secret_value()},request.state.token,method='PUT')
    return await admin(request.state.token,'password_change')


@router.post('/admin/logout/{scope}')
async def logout(scope:Literal['local','global'],request:Request,response:Response):
    token = request.state.token
    await admin(token,'signout_all' if scope=='global' else 'owner_logout')
    response.delete_cookie(COOKIE,path='/',secure=True,httponly=True,samesite='strict')
    await remote('/auth/v1/logout?scope='+scope,{},token)
    return {'ok':True}


@router.post('/access')
async def access(request:Request):
    return request.state.member


@router.post('/events/{kind}')
async def event(kind:Literal['fill','login'],request:Request):
    return {'ok':await log(kind,request.state.member['uid'],required=True)}
