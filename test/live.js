'use strict';

// Live check against the real API (not part of `npm test`). Needs SCROKROAD_API_KEY in the environment; prints no key.
//   SCROKROAD_API_KEY=... node test/live.js [model]
const helper = require('node-red-node-test-helper');
const scrokroad = require('../nodes/scrokroad.js');

helper.init(require.resolve('node-red'));
const model = process.argv[2] || 'minimax-m3.1-flash';
const key = process.env.SCROKROAD_API_KEY;
if (!key) {
	console.error('SCROKROAD_API_KEY is not set');
	process.exit(2);
}

const flow = [
	{ id: 'cfg', type: 'scrokroad-config', name: 'live', baseUrl: 'https://api.scrokroad.com/v1' },
	{ id: 'n1', type: 'scrokroad-chat', server: 'cfg', model, system: 'Reply with one word.', maxTokens: '16', timeout: 60000, wires: [['out']] },
	{ id: 'out', type: 'helper' },
];

helper.startServer(async () => {
	try {
		await helper.load(scrokroad, flow, { cfg: { apiKey: key } });
		const list = await helper.request().get('/scrokroad/models/cfg');
		console.log(`models via editor endpoint: ${list.status}, ${(list.body.models || []).length} ids`);
		const out = helper.getNode('out');
		const got = new Promise((resolve, reject) => {
			out.on('input', resolve);
			helper.getNode('n1').on('call:error', (c) => reject(c.args[0]));
		});
		helper.getNode('n1').receive({ payload: 'Say pong.' });
		const msg = await got;
		console.log(`reply: ${JSON.stringify(msg.payload)} · model ${msg.scrokroad.model} · usage ${JSON.stringify(msg.scrokroad.usage)} · id ${msg.scrokroad.id}`);
	} catch (err) {
		console.error(`live check failed: ${err && err.message}`);
		process.exitCode = 1;
	} finally {
		await helper.unload();
		helper.stopServer(() => {});
	}
});
