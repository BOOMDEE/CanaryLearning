import assert from 'node:assert/strict';
import test from 'node:test';
import { createVoidIdTokenRequest } from './oidc-client-auth.ts';

function decodeBasicCredentials(headers) {
  const authorization = new Headers(headers).get('authorization');
  assert.match(authorization ?? '', /^Basic [A-Za-z0-9+/]+=*$/u);
  const encoded = authorization.slice('Basic '.length);
  return Buffer.from(encoded, 'base64').toString('utf8');
}

test('uses client_secret_basic with application/x-www-form-urlencoded credentials', () => {
  const clientId = 'client:id + % 特殊';
  const clientSecret = 'secret: value+百分号%雪';
  const request = createVoidIdTokenRequest(
    clientId,
    clientSecret,
    'authorization-code:+ % 特殊码',
    'https://example.test/callback?next=a+b&symbol=%25',
    'verifier:+ % 非ASCII',
  );

  assert.equal(request.method, 'POST');
  const headers = new Headers(request.headers);
  assert.equal(headers.get('content-type'), 'application/x-www-form-urlencoded');

  const decodedBasic = decodeBasicCredentials(request.headers);
  const separator = decodedBasic.indexOf(':');
  assert.notEqual(separator, -1);
  assert.equal(decodedBasic.slice(0, separator), encodeFormValue(clientId));
  assert.equal(decodedBasic.slice(separator + 1), encodeFormValue(clientSecret));
  assert.equal(
    decodeFormValue(decodedBasic.slice(0, separator)),
    clientId,
  );
  assert.equal(
    decodeFormValue(decodedBasic.slice(separator + 1)),
    clientSecret,
  );

  const body = new URLSearchParams(request.body);
  assert.equal(body.get('code'), 'authorization-code:+ % 特殊码');
  assert.equal(body.get('redirect_uri'), 'https://example.test/callback?next=a+b&symbol=%25');
  assert.equal(body.get('code_verifier'), 'verifier:+ % 非ASCII');
  assert.equal(body.get('grant_type'), 'authorization_code');
  assert.equal(body.has('client_id'), false);
  assert.equal(body.has('client_secret'), false);
});

function encodeFormValue(value) {
  return new URLSearchParams([['value', value]]).toString().slice('value='.length);
}

function decodeFormValue(value) {
  return new URLSearchParams(`value=${value}`).get('value');
}
