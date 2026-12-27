# Changelog

## 0.1.5
- README, package description and keywords say which uncensored model families the node can call. No code change.
- README: the setup steps no longer mention the trial credit.

## 0.1.4
- The node turns yellow and says "reply cut: token limit" when `finish_reason` is `length`. The message is sent on as before.
- Links to create an account and a key in the config node's help. README: how to check for a cut reply, and the trial credit.

## 0.1.3
- README: link to create an account, and the credit needed before the first call.
- README: error codes for the catch node, and how to give each flow its own spend limit (set Max tokens; parallel calls add up).
- Example flow: Max tokens is set, and a catch node shows the error.
- package.json: `homepage` points to the setup guide.

## 0.1.2
- README links the setup guide at scrokroad.com/docs/integrations/node-red. First release published from GitHub Actions through npm Trusted Publishing (provenance); no code change.

## 0.1.1
- Renamed to `@scrokroad/node-red-scrokroad` (the Node-RED Flow Library requires a scoped name for new packages). `node-red-contrib-scrokroad` 0.1.0 is deprecated in its favour; no code change.

## 0.1.0
- `scrokroad chat` node: string or conversation in `msg.payload`, reply text out, usage and tool calls in `msg.scrokroad`.
- `scrokroad-config` node: API key as a Node-RED credential, base URL.
- Editor button that lists the models your key can call (`GET /models`, no cost).
- Example flow: Import → Examples → @scrokroad/node-red-scrokroad.
