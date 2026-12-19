'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildBody, toMessages, normalizeBaseUrl, chat, listModels, USER_AGENT } = require('../lib/client');

test('a string payload becomes one user message after the system prompt', () => {
	assert.deepEqual(toMessages('hi', 'be brief'), [
		{ role: 'system', content: 'be brief' },
		{ role: 'user', content: 'hi' },
	]);
});

test('a conversation keeps its own system message', () => {
	const conv = [{ role: 'system', content: 'a' }, { role: 'user', content: 'b' }];
	assert.equal(toMessages(conv, 'ignored'), conv);
});

test('bad payloads are refused with a clear error', () => {
	assert.throws(() => toMessages('  ', ''), /empty string/);
	assert.throws(() => toMessages({ text: 'x' }, ''), /string or an array/);
	assert.throws(() => toMessages([], ''), /string or an array/);
});

test('msg overrides node settings; empty settings are not sent', () => {
	const body = buildBody(
		{ payload: 'q', model: 'm2', temperature: 0.2, max_tokens: 50, reasoning_effort: 'none' },
		{ model: 'm1', system: '', temperature: '', maxTokens: '', reasoningEffort: '' },
	);
	assert.deepEqual(body, { model: 'm2', messages: [{ role: 'user', content: 'q' }], temperature: 0.2, max_tokens: 50, reasoning_effort: 'none' });
	const plain = buildBody({ payload: 'q' }, { model: 'm1', temperature: '', maxTokens: '', reasoningEffort: '' });
	assert.deepEqual(plain, { model: 'm1', messages: [{ role: 'user', content: 'q' }] });
	assert.throws(() => buildBody({ payload: 'q' }, {}), /no model/);
});

test('base URL: trailing slash dropped, non-http refused', () => {
	assert.equal(normalizeBaseUrl('https://api.scrokroad.com/v1/'), 'https://api.scrokroad.com/v1');
	assert.equal(normalizeBaseUrl(''), 'https://api.scrokroad.com/v1');
	assert.throws(() => normalizeBaseUrl('ftp://x'), /https/);
	assert.throws(() => normalizeBaseUrl('not a url'), /valid URL/);
});

function fakeFetch(status, json, seen) {
	return async (url, init) => {
		seen.push({ url, init });
		return { ok: status >= 200 && status < 300, status, statusText: 'x', text: async () => JSON.stringify(json) };
	};
}

test('chat sends the Bearer key, our User-Agent and the body to /chat/completions', async () => {
	const seen = [];
	const res = await chat({
		fetchImpl: fakeFetch(200, { id: 'c1', choices: [{ message: { content: 'ok' } }] }, seen),
		baseUrl: 'https://api.scrokroad.com/v1',
		apiKey: 'sk_test_synthetic',
		body: { model: 'm', messages: [] },
	});
	assert.equal(res.id, 'c1');
	assert.equal(seen[0].url, 'https://api.scrokroad.com/v1/chat/completions');
	assert.equal(seen[0].init.method, 'POST');
	assert.equal(seen[0].init.headers.Authorization, 'Bearer sk_test_synthetic');
	assert.match(seen[0].init.headers['User-Agent'], /^scrokroad-node-red\/\d+\.\d+\.\d+$/);
	assert.equal(seen[0].init.headers['User-Agent'], USER_AGENT);
});

test('API errors carry status and code, never the key', async () => {
	const seen = [];
	await assert.rejects(
		chat({
			fetchImpl: fakeFetch(402, { error: { message: 'Insufficient balance', code: 'insufficient_balance' } }, seen),
			baseUrl: undefined,
			apiKey: 'sk_test_synthetic',
			body: { model: 'm', messages: [] },
		}),
		(err) => err.status === 402 && err.code === 'insufficient_balance' && /HTTP 402: Insufficient balance/.test(err.message) && !err.message.includes('sk_test'),
	);
});

test('no key: refused before any request', async () => {
	const seen = [];
	await assert.rejects(chat({ fetchImpl: fakeFetch(200, {}, seen), apiKey: '', body: {} }), /no API key/);
	assert.equal(seen.length, 0);
});

test('timeout becomes a clear error', async () => {
	const never = (_url, init) =>
		new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
	await assert.rejects(chat({ fetchImpl: never, apiKey: 'k', body: {}, timeoutMs: 20 }), /no answer within 20 ms/);
});

test('listModels returns sorted ids from GET /models', async () => {
	const seen = [];
	const ids = await listModels({ fetchImpl: fakeFetch(200, { data: [{ id: 'b' }, { id: 'a' }, { nope: 1 }] }, seen), apiKey: 'k' });
	assert.deepEqual(ids, ['a', 'b']);
	assert.equal(seen[0].init.method, 'GET');
	assert.ok(seen[0].url.endsWith('/models'));
});
