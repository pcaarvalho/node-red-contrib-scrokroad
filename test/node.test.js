'use strict';

// Drives the real node inside a Node-RED runtime (node-red-node-test-helper) against a local stub of the API.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const helper = require('node-red-node-test-helper');
const scrokroad = require('../nodes/scrokroad.js');

helper.init(require.resolve('node-red'));

let stub;
let baseUrl;
const seen = [];

test.before(async () => {
	stub = http.createServer((req, res) => {
		let raw = '';
		req.on('data', (c) => (raw += c));
		req.on('end', () => {
			seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, ua: req.headers['user-agent'], body: raw ? JSON.parse(raw) : null });
			res.setHeader('Content-Type', 'application/json');
			if (req.headers.authorization === 'Bearer sk_test_limited') {
				res.statusCode = 402;
				res.end(JSON.stringify({ error: { message: 'This API key has reached its spending limit.', code: 'spend_limit_exceeded' } }));
			} else if (req.headers.authorization !== 'Bearer sk_test_synthetic') {
				res.statusCode = 401;
				res.end(JSON.stringify({ error: { message: 'Invalid API key', code: 'invalid_api_key' } }));
			} else if (raw.includes('cut me')) {
				res.end(JSON.stringify({ id: 'cmpl-2', model: 'minimax-m3.1-flash', choices: [{ message: { role: 'assistant', content: '{"urgency": "h' }, finish_reason: 'length' }], usage: { prompt_tokens: 3, completion_tokens: 8, total_tokens: 11 } }));
			} else if (req.url === '/v1/models') {
				res.end(JSON.stringify({ data: [{ id: 'qwen4-35b-uncensored' }, { id: 'minimax-m3.1-flash' }] }));
			} else {
				res.end(JSON.stringify({ id: 'cmpl-1', model: 'minimax-m3.1-flash', choices: [{ message: { role: 'assistant', content: 'pong' }, finish_reason: 'stop' }], usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4 } }));
			}
		});
	});
	await new Promise((r) => stub.listen(0, '127.0.0.1', r));
	baseUrl = `http://127.0.0.1:${stub.address().port}/v1`;
	await new Promise((r) => helper.startServer(r));
});

test.after(async () => {
	await new Promise((r) => helper.stopServer(r));
	await new Promise((r) => stub.close(r));
});

test.afterEach(async () => {
	await helper.unload();
	seen.length = 0;
});

function flow(model = 'minimax-m3.1-flash') {
	return [
		{ id: 'cfg', type: 'scrokroad-config', name: 'test', baseUrl },
		{ id: 'n1', type: 'scrokroad-chat', server: 'cfg', model, system: 'Answer in one word.', temperature: '', maxTokens: '8', reasoningEffort: '', timeout: 5000, wires: [['out']] },
		{ id: 'out', type: 'helper' },
	];
}

test('a string payload comes back as the reply text with usage', async () => {
	await helper.load(scrokroad, flow(), { cfg: { apiKey: 'sk_test_synthetic' } });
	const out = helper.getNode('out');
	const got = new Promise((resolve) => out.on('input', resolve));
	helper.getNode('n1').receive({ payload: 'ping' });
	const msg = await got;
	assert.equal(msg.payload, 'pong');
	assert.equal(msg.scrokroad.model, 'minimax-m3.1-flash');
	assert.deepEqual(msg.scrokroad.usage, { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4 });
	assert.equal(seen[0].url, '/v1/chat/completions');
	assert.match(seen[0].ua, /^scrokroad-node-red\//);
	assert.deepEqual(seen[0].body, { model: 'minimax-m3.1-flash', messages: [{ role: 'system', content: 'Answer in one word.' }, { role: 'user', content: 'ping' }], max_tokens: 8 });
});

test('a bad key raises a catchable node error with the HTTP status', async () => {
	await helper.load(scrokroad, flow(), { cfg: { apiKey: 'wrong' } });
	const n1 = helper.getNode('n1');
	const errored = new Promise((resolve) => n1.on('call:error', (call) => resolve(call)));
	n1.receive({ payload: 'ping' });
	const call = await errored;
	assert.match(String(call.args[0].message || call.args[0]), /HTTP 401: Invalid API key/);
	assert.ok(!JSON.stringify(call.args).includes('wrong'));
});

test('editor model list: ids only, for a deployed config node', async () => {
	await helper.load(scrokroad, flow(), { cfg: { apiKey: 'sk_test_synthetic' } });
	const res = await helper.request().get('/scrokroad/models/cfg').expect(200);
	assert.deepEqual(res.body, { models: ['minimax-m3.1-flash', 'qwen4-35b-uncensored'] });
	assert.ok(!JSON.stringify(res.body).includes('sk_test'));
	await helper.request().get('/scrokroad/models/nope').expect(404);
});

test('the example flow sets max_tokens, and its catch node receives a spend-limit refusal', { timeout: 5000 }, async () => {
	const example = require('../examples/chat.json');
	const chat = example.find((n) => n.type === 'scrokroad-chat');
	const server = example.find((n) => n.type === 'scrokroad-config');
	const debugIds = example.filter((n) => n.type === 'debug').map((n) => n.id);
	// The shipped flow, with the base URL on the stub and the debug nodes replaced by helpers to read what reaches them.
	const nodes = example
		.filter((n) => n.type !== 'inject')
		.map((n) => (n.type === 'debug' ? { id: n.id, z: 'tab', type: 'helper' } : n === server ? { ...n, baseUrl } : { ...n, z: 'tab' }));
	await helper.load([scrokroad, require('@node-red/nodes/core/common/25-catch.js')], [{ id: 'tab', type: 'tab', label: 'example' }, ...nodes], { [server.id]: { apiKey: 'sk_test_limited' } });
	const got = new Promise((resolve) => debugIds.forEach((id) => helper.getNode(id).on('input', (msg) => resolve({ id, msg }))));
	helper.getNode(chat.id).receive({ payload: 'ping' });
	const { id, msg } = await got;
	assert.equal(seen[0].body.max_tokens, 512);
	assert.equal(example.find((n) => n.id === id).complete, 'scrokroad.error');
	assert.equal(msg.scrokroad.error.code, 'spend_limit_exceeded');
	assert.equal(msg.scrokroad.error.status, 402);
});

test('a reply cut at the token limit is sent on, and the node says so', async () => {
	await helper.load(scrokroad, flow(), { cfg: { apiKey: 'sk_test_synthetic' } });
	const node = helper.getNode('n1');
	const statuses = [];
	node.status = (s) => statuses.push(s);
	const ask = (payload) => new Promise((resolve) => {
		helper.getNode('out').once('input', resolve);
		node.receive({ payload });
	});
	const msg = await ask('cut me');
	assert.equal(msg.payload, '{"urgency": "h');
	assert.equal(msg.scrokroad.finish_reason, 'length');
	assert.deepEqual(statuses.at(-1), { fill: 'yellow', shape: 'dot', text: 'reply cut: token limit' });
	await ask('ping');
	assert.equal(statuses.at(-1).fill, 'green');
});
