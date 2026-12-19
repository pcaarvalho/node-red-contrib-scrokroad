# Changelog

## Unreleased

- README: link to create an account, and the credit needed before the first call.

## 0.1.2
- README links the setup guide at scrokroad.com/docs/integrations/node-red. First release published from GitHub Actions through npm Trusted Publishing (provenance); no code change.

## 0.1.1
- Renamed to `@scrokroad/node-red-scrokroad` (the Node-RED Flow Library requires a scoped name for new packages). `node-red-contrib-scrokroad` 0.1.0 is deprecated in its favour; no code change.

## 0.1.0
- `scrokroad chat` node: string or conversation in `msg.payload`, reply text out, usage and tool calls in `msg.scrokroad`.
- `scrokroad-config` node: API key as a Node-RED credential, base URL.
- Editor button that lists the models your key can call (`GET /models`, no cost).
- Example flow: Import → Examples → @scrokroad/node-red-scrokroad.
