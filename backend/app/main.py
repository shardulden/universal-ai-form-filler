from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from . import platform

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.include_router(platform.router)


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return JSONResponse({'detail':'Check your input'},422)

@app.get('/health')
def health():
    return {'ok': True}


import os
import re
from .auth import authorized
from typing import Annotated

from fastapi import Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from .provider import Gemini, OpenAI, Provider, Suggestion
from .quota import reserve

ContextValue = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1500)]
ALLOWED = {'Certifications','Projects','Skills', 'Experience', 'Current position', 'Degree', 'Course', 'Academic details', 'School', 'College', 'University'}
PRIVATE = re.compile(r'password|passcode|passphrase|captcha|one.time|verification|payment|credit|debit|card|financial|bank|secret|authenticat|security|recovery|passport|social security|national id|aadhaar|token|api.key|\b(?:ssn|pin|otp|cvv|cvc|2fa|mfa|code|iban)\b|(?:\d[ -]?){12,}|\S+@\S+|https?://', re.I)


class Prompt(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    expected_provider: str | None = Field(default=None,max_length=16)
    question: str = Field(min_length=2, max_length=300)
    context: dict[str, ContextValue] = Field(min_length=1, max_length=5)


def provider(request:Request) -> Provider:
    if platform.managed():
        options=request.state.member['options']
        return (Gemini if options['provider']=='gemini' else OpenAI)(options['model'])
    return OpenAI()


@app.middleware('http')
async def protect(request: Request, call_next):
    path = request.url.path
    write = request.method not in ('GET','HEAD')
    managed = platform.managed()
    try:
        if write:
            size = request.headers.get('content-length', '')
            if not size.isdecimal() or len(size)>5 or int(size)>32768:
                raise HTTPException(413,'Invalid body size')
        if path != '/health':
            family = 'login' if path=='/login' and write else 'general'
            if not platform.throttle(request.client.host if request.client else 'local',family,8 if family=='login' else 240):
                raise HTTPException(429,'Please try later')
            if not managed:
                if path!='/suggest' or not await authorized(request.headers.get('authorization','')):
                    raise HTTPException(401,'Sign in required')
            elif path.startswith('/admin') or path in ('/login','/login.js','/style.css'):
                if write and (not os.getenv('ADMIN_ORIGIN') or request.headers.get('origin')!=os.getenv('ADMIN_ORIGIN') or not request.headers.get('content-type','').startswith('application/json')):
                    raise HTTPException(403,'Origin rejected')
                if path.startswith('/admin') and (path!='/admin' or request.cookies.get(platform.COOKIE)):
                    request.state.token=request.cookies.get(platform.COOKIE)
                    await platform.context(request.state.token,owner=True)
            else:
                auth=request.headers.get('authorization','')
                if not auth.startswith('Bearer '):
                    raise HTTPException(401,'Sign in required')
                request.state.member=await platform.context(auth[7:])
        result = await call_next(request)
    except HTTPException as exc:
        result=JSONResponse({'detail':exc.detail},exc.status_code)
    except Exception:
        result=JSONResponse({'detail':'Service unavailable'},500)
    if managed and result.status_code>=400 and result.status_code!=429:
        await platform.log('backend_error' if result.status_code>=500 else 'request_failed')
    result.headers['Content-Security-Policy']="default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self'"
    result.headers['X-Content-Type-Options']='nosniff'
    result.headers['Referrer-Policy']='no-referrer'
    result.headers['Cache-Control'] = 'no-store'
    return result


@app.post('/suggest', response_model=Suggestion)
async def suggest(prompt: Prompt, request:Request, service: Provider = Depends(provider)):
    if not prompt.context.keys() <= ALLOWED or any(PRIVATE.search(s) for s in [prompt.question, *prompt.context.values()]):
        raise HTTPException(422, 'Context not permitted')
    member = getattr(request.state,'member',None)
    if member and prompt.expected_provider != member['options']['provider']:
        raise HTTPException(409,'Review the selected AI provider again')
    if member and (not member['options']['ai'] or not await platform.log('ai',member['uid'],required=True)):
        raise HTTPException(429,'AI disabled or limit reached')
    if not member and not reserve(os.getenv('DB_PATH', 'usage.sqlite'), int(os.getenv('DAILY_LIMIT', '30'))):
        raise HTTPException(429, 'Daily limit reached')
    try:
        answer = await service.suggest(prompt.question, prompt.context)
    except Exception:
        if member:
            await platform.log('ai_error',member['uid'])
        raise HTTPException(502, 'Provider unavailable') from None
    if (answer.key and (answer.key not in prompt.context or answer.draft)) or PRIVATE.search(answer.draft) or (member and answer.draft and (not member['options']['drafts'] or answer.draft not in prompt.context.values())):
        if member:
            await platform.log('ai_error',member['uid'])
        raise HTTPException(502, 'Invalid proposal')
    return answer
