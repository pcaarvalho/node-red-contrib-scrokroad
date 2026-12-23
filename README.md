# @scrokroad/node-red-scrokroad

A Node-RED node that sends chat requests to [Scrokroad](https://scrokroad.com/?utm_source=node-red&utm_medium=plugin&utm_campaign=distribution-1217&utm_content=readme) and returns the reply.

Scrokroad serves open-weight models, including uncensored variants, through one OpenAI-compatible API (`https://api.scrokroad.com/v1`) on prepaid USD credits. Use of uncensored models is governed by the [Acceptable Use Policy](https://scrokroad.com/acceptable-use?utm_source=node-red&utm_medium=plugin&utm_campaign=distribution-1217&utm_content=readme).

## Install

In Node-RED: **Menu → Manage palette → Install**, search `@scrokroad/node-red-scrokroad`. Or, in your Node-RED user directory (usually `~/.node-red`):

```bash
npm install @scrokroad/node-red-scrokroad
```

Requires Node-RED 3.0 or later and Node.js 18 or later.

## Set up

Step-by-step guide with a first call: https://scrokroad.com/docs/integrations/node-red

1. [Create a Scrokroad account](https://scrokroad.com/signup?utm_source=node-red&utm_medium=plugin&utm_campaign=distribution-1217&utm_content=readme), then create a key under **API keys**: it is free and shown once. A new account starts at $0, and a call without credit returns `402`: add credits, from $5, under **Billing**. An account that has never paid can claim one small trial credit in the playground while it is available. No card needed. A per-key spend limit is optional.
2. Drop a **scrokroad chat** node (palette category **AI**), open it, and add a **Scrokroad** config node with the key. Node-RED keeps the key as a credential, outside the flow file.
3. Deploy, then press the refresh button next to **Model** to list the models your key can call. That calls `GET /models`, runs no inference and costs nothing.

Or import the example: **Menu → Import → Examples → @scrokroad/node-red-scrokroad → chat**.

## Use

| Input | |
|---|---|
| `msg.payload` | A string (the user message) or a conversation: an array of `{role, content}` |
| `msg.model` | Optional, overrides the node's model |
| `msg.system` | Optional, overrides the node's system prompt (ignored if the conversation already has a system message) |
| `msg.temperature`, `msg.max_tokens`, `msg.reasoning_effort`, `msg.tools` | Optional, passed to the API |

| Output | |
|---|---|
| `msg.payload` | The reply text |
| `msg.scrokroad` | `id`, `model`, `finish_reason`, `usage` (token counts) and `tool_calls`, if any |

**Check `msg.scrokroad.finish_reason` before you act on the reply.** When it is `length`, the reply was cut at Max tokens. The API still answers 200 and the flow goes on, so a cut JSON or summary can look complete. The node turns yellow and shows "reply cut: token limit"; to stop the flow, add a **switch** node on `msg.scrokroad.finish_reason`.

Errors (bad key, insufficient credit, unknown model, timeout) are raised as node errors, so a **catch** node can handle them; `msg.scrokroad.error` carries the HTTP status and code. Without a **catch** node the flow stops there and the error only appears in the log.

| `msg.scrokroad.error.code` | HTTP | Meaning |
|---|---|---|
| `spend_limit_exceeded` | 402 | The call could take the key past its spend limit |
| `insufficient_credits` | 402 | The account has no credit for this call |
| `invalid_api_key`, `api_key_revoked` | 401 | Wrong or revoked key |
| `upstream_unavailable`, `model_unavailable` | 503 | The model is unavailable right now |

`reasoning_effort: "none"` turns reasoning off on the models whose page lists `off` (DeepSeek V4.1 Flash, the V4.1 Flash 1214 Uncensored variants and Qwen4 35B Uncensored). On other models it is mapped to the lowest level the model has.

Models, prices and context windows: https://scrokroad.com/models?utm_source=node-red&utm_medium=plugin&utm_campaign=distribution-1217&utm_content=readme

## A spend limit per flow

Create one key per flow, each with its own spend limit, and give each flow its own **Scrokroad** config node. Flows that share a config node share the key and its limit. When a call could take the key past the limit, Scrokroad refuses it before running it and the **catch** node receives `spend_limit_exceeded`; flows with other keys keep running.

Two things to know:

1. **Set Max tokens** (the node's field or `msg.max_tokens`). While a call runs, its maximum possible cost counts against the limit. With Max tokens empty, one call can hold everything the key has left, so another call at the same time can be refused. When little is left, the reply can also be cut short: `msg.scrokroad.finish_reason` is then `length`.
2. **Parallel calls add up.** Each running call counts at its maximum cost, so several at once can be refused with `spend_limit_exceeded` while the key still has room. The same call can work once the others finish.

The limit is a total, not monthly: it does not reset, and a key's limit cannot be changed in the console. To continue, create a new key.

## What this node sends

- Chat requests (messages and the options above) go to the config node's Base URL (`/chat/completions`) with the API key as a Bearer token and the User-Agent `scrokroad-node-red/<version>`. The model list goes to `/models`.
- Nothing else: no telemetry, no other hosts, no runtime dependencies.
- Usage is billed to your Scrokroad account. Scrokroad states that it never stores your prompts or completions; see https://scrokroad.com.

## Without this node

Any OpenAI-compatible HTTP request works too: `POST https://api.scrokroad.com/v1/chat/completions` with `Authorization: Bearer <key>`. This node adds the credential handling, the model list and the error handling.

## Develop

```bash
npm ci
npm test            # offline: unit tests + the node inside a Node-RED runtime against a local stub
```

Contact: hello@scrokroad.com · License: MIT
