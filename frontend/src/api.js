const API_BASE = import.meta.env.VITE_API_URL ?? '';

/**
 * Sends a message and streams the reply.
 * The backend answers with newline-delimited JSON: one {content, done, error} object per line.
 */
export async function streamChat({ message, conversationId, history, settings, documents, onToken, signal }) {
  const response = await fetch(`${API_BASE}/api/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, conversationId, history, settings, documents }),
    signal,
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (body?.message) detail = body.message;
    } catch {
      /* response was not JSON */
    }
    throw new Error(detail);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  let completed = false;
  const handleLine = (line) => {
    if (!line.trim()) return;
    const chunk = JSON.parse(line);
    if (chunk.error) throw new Error(chunk.error);
    if (chunk.content) onToken(chunk.content);
    if (chunk.done) completed = true;
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    lines.forEach(handleLine);
  }
  buffer += decoder.decode();
  handleLine(buffer);
  if (!completed) throw new Error('The reply was interrupted. Try again.');
}

export async function fetchModelSettings(signal) {
  const response = await fetch(`${API_BASE}/api/chat/settings`, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('Could not load response settings.');
  return response.json();
}

export async function accountRequest(path = '', { method = 'GET', body, username } = {}) {
  const response = await fetch(`${API_BASE}/api/account${path}`, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      'X-Nova-Request': '1',
      ...(username ? { 'X-Nova-Account': username } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    const fallback = response.status === 429
      ? 'Too many sign-in attempts. Wait a minute and try again.'
      : 'Account service is unavailable. Try again.';
    const error = new Error(detail?.message || fallback);
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? undefined : response.json();
}

export async function clearConversation(conversationId) {
  try {
    await fetch(`${API_BASE}/api/chat/${encodeURIComponent(conversationId)}`, { method: 'DELETE' });
  } catch {
    /* best effort: the server forgets idle conversations on restart anyway */
  }
}

async function parseErrorMessage(response, fallback) {
  const detail = await response.json().catch(() => null);
  const error = new Error(detail?.message || fallback);
  error.status = response.status;
  return error;
}

export async function createShareLink(payload) {
  const response = await fetch(`${API_BASE}/api/shares`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw await parseErrorMessage(response, 'Could not create share link.');
  return response.json();
}

export async function fetchSharedChat(token, signal) {
  const response = await fetch(`${API_BASE}/api/shares/${encodeURIComponent(token)}`, {
    signal,
    cache: 'no-store',
  });
  if (!response.ok) throw await parseErrorMessage(response, 'Could not load shared conversation.');
  return response.json();
}

export async function updateShareLink(token, manageToken, payload) {
  const response = await fetch(`${API_BASE}/api/shares/${encodeURIComponent(token)}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(manageToken ? { 'X-Nova-Share-Secret': manageToken } : {}),
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw await parseErrorMessage(response, 'Could not update share link.');
  return response.json();
}

export async function revokeShareLink(token, manageToken) {
  const response = await fetch(`${API_BASE}/api/shares/${encodeURIComponent(token)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: manageToken ? { 'X-Nova-Share-Secret': manageToken } : {},
  });
  if (!response.ok && response.status !== 404 && response.status !== 410) {
    throw await parseErrorMessage(response, 'Could not revoke share link.');
  }
}
