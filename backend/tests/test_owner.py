"""Endpoint authorization with a simulated Supabase boundary, no external traffic."""
import os
import unittest
from unittest.mock import patch
from uuid import uuid4

import httpx
from fastapi import HTTPException
from backend.app.main import app, provider
from backend.app.provider import Suggestion
from backend.app import platform


class OwnerTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.origin = 'https://console.example.test'
        self.member = str(uuid4())
        self.owner = str(uuid4())
        self.suspended = False
        self.events = []
        self.options = dict(ai=True, drafts=False, provider='openai', model='gpt-4.1-mini', daily=2, automatic=False, google=True, custom=True, announcement='')
        self.enterContext(patch.dict(os.environ, PLATFORM_MODE='managed', ADMIN_ORIGIN=self.origin))
        self.enterContext(patch.object(platform, 'remote', self.remote))
        platform.windows.clear()
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=self.origin, headers={'origin':self.origin})
        self.addAsyncCleanup(self.client.aclose)

    async def remote(self, path, body=None, token=None, *, service=False, method='POST'):
        if path.startswith('/auth/v1/token'):
            return {'access_token': 'owner-test' if body['email']=='owner@example.test' else 'member-test'}
        if path.endswith('platform_context'):
            if token == 'owner-test':
                return {'uid':self.owner, 'owner':True, 'options':self.options}
            if token == 'member-test' and not self.suspended:
                return {'uid':self.member, 'owner':False, 'options':self.options}
            raise HTTPException(403, 'Inactive')
        if path.endswith('platform_log'):
            self.assertTrue(service)
            self.events.append(body['kind'])
            return True
        if path.endswith('platform_admin'):
            self.assertEqual(token, 'owner-test')
            self.events.append(body['op'])
            if body['op']=='overview':
                return {'users':[{'id':self.member,'email':'user@example.test'}], 'options':self.options}
            if body['op']=='suspend':
                self.suspended=True
            if body['op']=='invite':
                self.assertEqual(body['target_user'],self.member)
            return {'ok':True}
        if path=='/auth/v1/invite':
            self.assertTrue(service)
            self.assertEqual(set(body),{'email'})
            return {'id':self.member}
        if path.startswith('/auth/v1/logout'):
            return {}
        self.fail(path)

    async def sign_in(self):
        r=await self.client.post('/login',json={'email':'owner@example.test','password':'fixture-only'})
        self.assertEqual(r.status_code,200,r.text)
        self.assertIn('HttpOnly',r.headers['set-cookie'])
        self.assertIn('Secure',r.headers['set-cookie'])
        self.assertNotIn('owner-test',r.text)

    async def test_owner_flow(self):
        self.assertEqual((await self.client.get('/login')).status_code,200)
        await self.sign_in()
        for path in ['/admin','/admin/style.css','/admin/app.js','/admin/data']:
            self.assertEqual((await self.client.get(path)).status_code,200,path)
        r=await self.client.post('/admin/invite',json={'email':'user@example.test','role':'owner'})
        self.assertEqual(r.status_code,422)
        r=await self.client.post('/admin/invite',json={'email':'user@example.test'})
        self.assertEqual(r.status_code,200,r.text)
        self.assertIn('invite',self.events)
        auth={'authorization':'Bearer member-test'}
        self.assertEqual((await self.client.post('/access',json={},headers=auth)).status_code,200)
        self.assertEqual((await self.client.post('/admin/users/'+self.member+'/suspend',json={})).status_code,200)
        self.assertEqual((await self.client.post('/access',json={},headers=auth)).status_code,403)
        self.assertEqual((await self.client.post('/admin/logout/local',json={})).status_code,200)
        self.assertEqual((await self.client.get('/admin/data')).status_code,401)

    async def test_member_cannot_open_console(self):
        r=await self.client.post('/login',json={'email':'user@example.test','password':'fixture-only'})
        self.assertEqual(r.status_code,403)
        self.assertNotIn('set-cookie',r.headers)
        self.client.cookies.set(platform.COOKIE,'member-test')
        for path in ['/admin','/admin/app.js','/admin/data']:
            self.assertEqual((await self.client.get(path)).status_code,403,path)
        self.assertEqual((await self.client.post('/admin/settings',json=self.options)).status_code,403)
        self.assertNotIn('settings',self.events)

    async def test_origin_and_rate(self):
        await self.sign_in()
        self.assertEqual((await self.client.post('/admin/settings',headers={'origin':'https://unrelated.example'},json=self.options)).status_code,403)
        for _ in range(8):
            result=await self.client.post('/login',json={})
        self.assertEqual(result.status_code,429)

    async def test_unverified_ai_content_is_rejected(self):
        class Stub:
            async def suggest(self,question,context):
                return Suggestion(key='',draft='I have 20 years of experience.')
        app.dependency_overrides[provider]=Stub
        self.addCleanup(app.dependency_overrides.clear)
        data={'expected_provider':'openai','question':'Describe your skills','context':{'Skills':'Python'}}
        r=await self.client.post('/suggest',json=data,headers={'authorization':'Bearer member-test'})
        self.assertEqual(r.status_code,502,r.text)
        self.assertNotIn('20 years',r.text)
        self.assertIn('ai_error',self.events)
