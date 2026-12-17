import os
import tempfile
import unittest
from unittest.mock import patch

import httpx

from backend.app.main import app, provider
from backend.app.provider import Suggestion


class Stub:
    async def suggest(self, question, context):
        return Suggestion(key='', draft='I work with Python.')


class ServiceTest(unittest.IsolatedAsyncioTestCase):
    async def test_cloud_auth(self):
        from unittest.mock import AsyncMock
        from backend.app.auth import authorized
        with patch.dict(os.environ, SUPABASE_URL='https://project.example', SUPABASE_PUBLISHABLE_KEY='sb_publishable_example', APP_TOKEN='x'*40):
            with patch.object(httpx.AsyncClient, 'get', new_callable=AsyncMock) as get:
                get.return_value = httpx.Response(401)
                self.assertFalse(await authorized('Bearer '+'x'*40))
                get.return_value = httpx.Response(200, json={'id':'c2ad88b5-291b-4d3b-b666-bccf11425c1f','email_confirmed_at':'2026-01-01'})
                self.assertTrue(await authorized('Bearer example'))
                get.assert_called_with('https://project.example/auth/v1/user', headers={'apikey':'sb_publishable_example','Authorization':'Bearer example'})
                get.side_effect = httpx.ConnectError('offline')
                self.assertFalse(await authorized('Bearer example'))

    async def test_service(self):
        with tempfile.TemporaryDirectory() as directory, patch.dict(os.environ, SUPABASE_URL='', SUPABASE_PUBLISHABLE_KEY='', APP_TOKEN='z'*40, DAILY_LIMIT='1', DB_PATH=directory+'/test.sqlite'):
            app.dependency_overrides[provider] = Stub
            self.addCleanup(app.dependency_overrides.clear)
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='https://test') as client:
                data = {'question': 'Describe your interests', 'context': {'Skills': 'Python'}}
                self.assertEqual((await client.post('/suggest', json=data)).status_code, 401)
                client.headers['Authorization'] = 'Bearer '+'z'*40
                for invalid in [{'question': 'Password?'}, {'context': {'Phone': '123'}}, {'context': {}}, {'question': 'OTP'}]:
                    self.assertEqual((await client.post('/suggest', json=data|invalid)).status_code, 422)
                self.assertEqual((await client.post('/suggest', json=data)).json()['draft'], 'I work with Python.')
                self.assertEqual((await client.post('/suggest', json=data)).status_code, 429)
                self.assertTrue((await client.get('/health')).json()['ok'])
