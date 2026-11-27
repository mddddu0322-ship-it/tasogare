# ChatGPT integration (experimental)

This branch adds authenticated MCP events at /mcp, retaining the original reader. Events: annotation.created (written reader notes only), reading.bell (explicit requests), vocab.created (optional). AI-written notes and ordinary highlights do not trigger these subscriptions.

Run node --check server/server.mjs and node --test server/test-events.mjs before deploying.

Set separate strong random TASOGARE_AUTH_KEY (24+ characters) and MCP_AUTH_TOKEN (32+ characters), and PUBLIC_BASE_URL to the real HTTPS origin. Never commit these values. Mount persistent storage at /var/data. Render free services do not provide persistent disks; use only synthetic text on ephemeral deployments. Do not upload real books until storage and authentication have been validated.

Connect ChatGPT via OAuth at the HTTPS /mcp endpoint. Enter the site access key at the authorization prompt. Existing web login uses ?key=; avoid sharing URLs containing the key.

Limitations: single-user experimental authorization, in-memory OAuth clients, no replay across interruption, no dual signature rotation, no completed live MCP client interoperability test. Test unauthorized access, PKCE, callback verification, event delivery and duplicate replies before production use. The existing author labels are retained for UI compatibility. Do not enable automatic upstream InKieran event forwarding unless explicitly configured.
