'use strict';

const { buildBody, chat, listModels, DEFAULT_BASE_URL } = require('../lib/client');

module.exports = function register(RED) {
	/** Config node: holds the API key (Node-RED credential, encrypted in the flows credentials file) and the base URL. */
	function ScrokroadConfigNode(config) {
		RED.nodes.createNode(this, config);
		this.name = config.name;
		this.baseUrl = config.baseUrl || DEFAULT_BASE_URL;
	}
	RED.nodes.registerType('scrokroad-config', ScrokroadConfigNode, {
		credentials: { apiKey: { type: 'password' } },
	});

	/** Chat node: msg.payload (string or messages) → Scrokroad → msg.payload (the reply text). */
	function ScrokroadChatNode(config) {
		RED.nodes.createNode(this, config);
		const node = this;
		const server = RED.nodes.getNode(config.server);
		const settings = {
			model: config.model,
			system: config.system,
			temperature: config.temperature,
			maxTokens: config.maxTokens,
			reasoningEffort: config.reasoningEffort,
		};
		const timeoutMs = Number(config.timeout) > 0 ? Number(config.timeout) : 120000;

		node.on('input', async (msg, send, done) => {
			if (!server) {
				node.status({ fill: 'red', shape: 'ring', text: 'no config' });
				done(new Error('Scrokroad: select a Scrokroad config node'));
				return;
			}
			node.status({ fill: 'blue', shape: 'dot', text: 'requesting' });
			try {
				const body = buildBody(msg, settings);
				const res = await chat({ baseUrl: server.baseUrl, apiKey: server.credentials && server.credentials.apiKey, body, timeoutMs });
				const choice = Array.isArray(res.choices) ? res.choices[0] : undefined;
				const message = (choice && choice.message) || {};
				msg.payload = typeof message.content === 'string' ? message.content : '';
				msg.scrokroad = {
					id: res.id,
					model: res.model,
					finish_reason: choice && choice.finish_reason,
					usage: res.usage,
					tool_calls: message.tool_calls,
				};
				// The API answers 200 for a reply cut at the token limit: only finish_reason says that it is incomplete.
				if (choice && choice.finish_reason === 'length') node.status({ fill: 'yellow', shape: 'dot', text: 'reply cut: token limit' });
				else node.status({ fill: 'green', shape: 'dot', text: res.model || body.model });
				send(msg);
				done();
			} catch (err) {
				node.status({ fill: 'red', shape: 'ring', text: err.status ? `HTTP ${err.status}` : 'error' });
				msg.scrokroad = { error: { message: err.message, status: err.status, code: err.code } };
				done(err);
			}
		});
		node.on('close', () => node.status({}));
	}
	RED.nodes.registerType('scrokroad-chat', ScrokroadChatNode);

	/**
	 * Editor helper: model ids for a DEPLOYED config node (GET /models: no inference, no cost). The key never leaves the
	 * runtime: the editor sends only the config node id, and the answer carries only model ids.
	 */
	RED.httpAdmin.get('/scrokroad/models/:id', RED.auth.needsPermission('scrokroad-config.read'), async (req, res) => {
		const server = RED.nodes.getNode(req.params.id);
		if (!server || server.type !== 'scrokroad-config') {
			res.status(404).json({ error: 'Deploy the Scrokroad config node first' });
			return;
		}
		try {
			res.json({ models: await listModels({ baseUrl: server.baseUrl, apiKey: server.credentials && server.credentials.apiKey }) });
		} catch (err) {
			res.status(502).json({ error: err.message });
		}
	});
};
