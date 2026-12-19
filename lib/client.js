'use strict';

/**
 * Minimal Scrokroad client for Node-RED: OpenAI-compatible Chat Completions and the model list.
 * No runtime dependencies (global fetch, Node.js 18+). The API key is sent only to the configured base URL, as a
 * Bearer token, and never appears in a message, an error or a log line written by this package.
 */

const pkg = require('../package.json');

const DEFAULT_BASE_URL = 'https://api.scrokroad.com/v1';
const USER_AGENT = `scrokroad-node-red/${pkg.version}`;

/** Trim, drop trailing slashes, require http(s). Throws on anything else. */
function normalizeBaseUrl(value) {
	const raw = String(value || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
	let url;
	try {
		url = new URL(raw);
	} catch {
		throw new Error('Scrokroad: the Base URL is not a valid URL');
	}
	if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Scrokroad: the Base URL must use https');
	return raw;
}

/**
 * Turn msg.payload into chat messages:
 *  - a string becomes one user message (after the optional system prompt);
 *  - an array of {role, content} is used as the conversation (the system prompt is prepended unless it already has one).
 */
function toMessages(payload, systemPrompt) {
	const system = systemPrompt ? [{ role: 'system', content: String(systemPrompt) }] : [];
	if (typeof payload === 'string') {
		if (payload.trim() === '') throw new Error('Scrokroad: msg.payload is an empty string');
		return [...system, { role: 'user', content: payload }];
	}
	if (Array.isArray(payload) && payload.length > 0 && payload.every((m) => m && typeof m.role === 'string' && 'content' in m)) {
		return payload.some((m) => m.role === 'system') ? payload : [...system, ...payload];
	}
	throw new Error('Scrokroad: msg.payload must be a string or an array of {role, content} messages');
}

/** Request body from node settings, overridable per message (msg.model, msg.temperature, msg.max_tokens, msg.reasoning_effort). */
function buildBody(msg, settings) {
	const model = msg.model || settings.model;
	if (!model || typeof model !== 'string') throw new Error('Scrokroad: no model set (node setting or msg.model)');
	const body = { model, messages: toMessages(msg.payload, msg.system ?? settings.system) };
	const temperature = msg.temperature ?? settings.temperature;
	if (temperature !== undefined && temperature !== '' && temperature !== null) body.temperature = Number(temperature);
	const maxTokens = msg.max_tokens ?? settings.maxTokens;
	if (maxTokens !== undefined && maxTokens !== '' && maxTokens !== null && Number(maxTokens) > 0) body.max_tokens = Math.floor(Number(maxTokens));
	const effort = msg.reasoning_effort ?? settings.reasoningEffort;
	if (effort) body.reasoning_effort = String(effort);
	if (Array.isArray(msg.tools) && msg.tools.length) body.tools = msg.tools;
	return body;
}

class ScrokroadError extends Error {
	constructor(message, status, code) {
		super(message);
		this.name = 'ScrokroadError';
		this.status = status;
		this.code = code;
	}
}

async function request(fetchImpl, baseUrl, apiKey, path, init, timeoutMs) {
	if (!apiKey) throw new ScrokroadError('Scrokroad: no API key in the Scrokroad config node', 0, 'missing_key');
	const controller = new AbortController();
	const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;
	try {
		const res = await fetchImpl(`${normalizeBaseUrl(baseUrl)}${path}`, {
			...init,
			signal: controller.signal,
			headers: {
				Authorization: `Bearer ${apiKey}`,
				'Content-Type': 'application/json',
				Accept: 'application/json',
				'User-Agent': USER_AGENT,
			},
		});
		const text = await res.text();
		let json;
		try {
			json = text ? JSON.parse(text) : {};
		} catch {
			json = {};
		}
		if (!res.ok) {
			const detail = json && json.error && typeof json.error.message === 'string' ? json.error.message : res.statusText;
			const code = json && json.error && json.error.code ? String(json.error.code) : undefined;
			throw new ScrokroadError(`Scrokroad: HTTP ${res.status}${detail ? `: ${detail}` : ''}`, res.status, code);
		}
		return json;
	} catch (err) {
		if (err && err.name === 'AbortError') throw new ScrokroadError(`Scrokroad: no answer within ${timeoutMs} ms`, 0, 'timeout');
		throw err;
	} finally {
		if (timer) clearTimeout(timer);
	}
}

/** POST /chat/completions. Returns the parsed response. */
function chat({ fetchImpl = fetch, baseUrl, apiKey, body, timeoutMs = 120000 }) {
	return request(fetchImpl, baseUrl, apiKey, '/chat/completions', { method: 'POST', body: JSON.stringify(body) }, timeoutMs);
}

/** GET /models (no inference, no cost). Returns sorted ids. */
async function listModels({ fetchImpl = fetch, baseUrl, apiKey, timeoutMs = 15000 }) {
	const json = await request(fetchImpl, baseUrl, apiKey, '/models', { method: 'GET' }, timeoutMs);
	const ids = Array.isArray(json.data) ? json.data.map((m) => m && m.id).filter((id) => typeof id === 'string') : [];
	return ids.sort();
}

module.exports = { DEFAULT_BASE_URL, USER_AGENT, normalizeBaseUrl, toMessages, buildBody, chat, listModels, ScrokroadError };
