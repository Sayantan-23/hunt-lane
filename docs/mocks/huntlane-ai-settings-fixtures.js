const providers = {
  Gemini: ['Gemini Flash', 'Gemini Pro'],
  OpenRouter: ['Gemini Flash on OpenRouter', 'Claude Sonnet on OpenRouter'],
  OpenAI: ['GPT', 'GPT mini'],
  Anthropic: ['Claude Sonnet', 'Claude Haiku'],
};
const endpoint = 'http://127.0.0.1:3101/mcp';
const tokenSample = 'huntlane_mock_token_for_preview';
const setupByClient = {
  'Codex CLI': () => [
    'Set HUNTLANE_MCP_TOKEN to the token shown above.',
    '',
    'codex mcp add huntlane --url ' + endpoint +
      ' --bearer-token-env-var HUNTLANE_MCP_TOKEN',
  ].join('\n'),
  'Claude Code': () => [
    'Set HUNTLANE_MCP_TOKEN to the token shown above.',
    '',
    'claude mcp add --transport http huntlane ' + endpoint +
      " --header 'Authorization: Bearer ${HUNTLANE_MCP_TOKEN}'",
  ].join('\n'),
};

const byId = (id) => document.getElementById(id);
const provider = byId('provider');
const model = byId('model');
const key = byId('provider-key');
const providerForm = byId('provider-form');
const activeProvider = byId('active-provider');
const providerFeedback = byId('provider-feedback');
const dialog = byId('mcp-dialog');
const tokenForm = byId('token-form');
const tokenReveal = byId('token-reveal');
const client = byId('client');
const tokenLabel = byId('token-label');

function updateModels() {
  const [defaultModel, ...alternatives] = providers[provider.value];
  model.replaceChildren(new Option(defaultModel + ' (default)', defaultModel), ...alternatives.map((name) => new Option(name)));
  updateActiveModel();
}

function updateActiveModel() {
  byId('active-model').textContent = 'Model: ' + model.selectedOptions[0].text;
}

function hasSampleKey() {
  if (key.value.trim()) return true;
  providerFeedback.textContent = 'Enter a sample API key to try this step.';
  key.focus();
  return false;
}

provider.replaceChildren(...Object.keys(providers).map((name) => new Option(name)));
model.addEventListener('change', () => {
  updateActiveModel();
  providerFeedback.textContent = 'Model updated for this preview.';
});
byId('test-provider').addEventListener('click', () => {
  if (hasSampleKey()) providerFeedback.textContent = 'Test succeeded in this mockup.';
});
providerForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!hasSampleKey()) return;
  byId('provider-title').textContent = provider.value;
  updateModels();
  byId('model-settings').open = false;
  providerFeedback.textContent = 'Provider saved for this preview.';
  key.value = '';
  providerForm.hidden = true;
  activeProvider.hidden = false;
  byId('edit-provider').focus();
});
function showProviderForm() {
  activeProvider.hidden = true;
  providerForm.hidden = false;
  provider.focus();
}
byId('edit-provider').addEventListener('click', () => {
  providerFeedback.textContent = 'Enter a sample key to preview changing the provider.';
  showProviderForm();
});
byId('disconnect').addEventListener('click', () => {
  providerFeedback.textContent = 'Provider disconnected.';
  showProviderForm();
});

byId('endpoint').textContent = endpoint;
byId('open-mcp').addEventListener('click', () => {
  tokenForm.hidden = false;
  tokenReveal.hidden = true;
  byId('mcp-title').textContent = 'Create a connection';
  tokenLabel.value = client.value;
  dialog.showModal();
});
client.addEventListener('change', () => { tokenLabel.value = client.value; });
tokenForm.addEventListener('submit', (event) => {
  event.preventDefault();
  byId('saved-token-label').textContent = tokenLabel.value.trim();
  byId('token-row').hidden = false;
  byId('open-mcp').hidden = true;
  byId('mcp-title').textContent = 'Connect your assistant';
  byId('revealed-token').value = tokenSample;
  byId('setup-title').textContent = client.value + ' setup';
  byId('setup').textContent = setupByClient[client.value]();
  byId('copy-feedback').textContent = '';
  byId('mcp-feedback').textContent = 'Connection token created for this preview.';
  tokenForm.hidden = true;
  tokenReveal.hidden = false;
  byId('copy-instruction').focus();
});
byId('copy-token').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(tokenSample);
    byId('copy-feedback').textContent = 'Sample token copied.';
  } catch {
    byId('revealed-token').select();
    byId('copy-feedback').textContent = 'Sample token selected. Copy it using your keyboard.';
  }
});
dialog.addEventListener('close', () => {
  byId('revealed-token').value = '';
  if (!byId('token-row').hidden) byId('revoke').focus();
});
byId('revoke').addEventListener('click', () => {
  byId('token-row').hidden = true;
  byId('open-mcp').hidden = false;
  byId('mcp-feedback').textContent = 'Connection revoked.';
  byId('open-mcp').focus();
});
