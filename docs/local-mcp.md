# Local HuntLane MCP

Local MCP lets Claude Code or Codex CLI read selected jobs, personas, résumés and cover letters from HuntLane. Tokens can also allow the assistant to save new drafts. The assistant uses the AI connection already configured in that client. HuntLane's AI key is optional.

## Enable the listener

Set `ENABLE_MCP=true` in your HuntLane environment. With Docker Compose, recreate the backend service so it applies the setting, loopback port mapping, and database migration. The MCP endpoint is `http://127.0.0.1:3101/mcp`. For a native backend process, the listener binds to `127.0.0.1` by default. Compose binds the host-facing port to loopback and keeps the internal listener on its Docker network.

Sign in to HuntLane and open **Settings → Local MCP → Create connection token**. Choose the client, name the connection, and enable **Allow saving new drafts** if needed. Copy the token during its one-time reveal. A token grants access to the selected HuntLane account, separately from extension keys.

## Register in Bash

Keep the token out of shell history by reading it into the client environment.

```bash
read -rsp 'HuntLane MCP token: ' HUNTLANE_MCP_TOKEN
export HUNTLANE_MCP_TOKEN
```

Run the appropriate registration command and start the assistant from the same terminal. Repeat the token prompt when starting a new terminal session.

**Claude Code**

```bash
claude mcp add --transport http huntlane http://127.0.0.1:3101/mcp \
  --header 'Authorization: Bearer ${HUNTLANE_MCP_TOKEN}'
```

**Codex CLI**

```bash
codex mcp add huntlane --url http://127.0.0.1:3101/mcp \
  --bearer-token-env-var HUNTLANE_MCP_TOKEN
```

## Draft a document

Ask your assistant to find one of your saved jobs and a persona you approve. It can also use a job description you paste into chat. Ask it to use facts from your selected persona and return the HuntLane links after saving. Review the draft before sending it anywhere. Saving an edited version creates another draft and preserves the original.

> Use the persona I select to draft a résumé and a cover letter for this saved job. Use only work history in that persona. Save both as new drafts in HuntLane and give me their links.

Revoke a token from **Settings → Local MCP** to stop future requests using it. Hosted MCP authorization for ChatGPT web is a separate integration.
