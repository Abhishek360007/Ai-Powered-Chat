const EXPORT_FORMAT = 'nova-conversation';
const EXPORT_VERSION = 1;

export function exportConversationJson(conversation) {
  return JSON.stringify(
    {
      format: EXPORT_FORMAT,
      version: EXPORT_VERSION,
      conversation,
    },
    null,
    2,
  );
}

export function exportConversationMarkdown(conversation) {
  const messages = conversation.messages
    .map((message) => {
      const speaker = message.role === 'user' ? 'You' : 'Nova';
      const time = Number.isFinite(message.createdAt)
        ? `\n_${new Date(message.createdAt).toLocaleString()}_\n`
        : '';
      return `## ${speaker}${time}\n${message.content}`;
    })
    .join('\n\n---\n\n');

  return `# ${conversation.title}\n\n${messages}\n`;
}

export function parseConversationImport(json) {
  const data = JSON.parse(json);
  if (
    !data ||
    data.format !== EXPORT_FORMAT ||
    data.version !== EXPORT_VERSION ||
    !data.conversation ||
    typeof data.conversation !== 'object'
  ) {
    throw new Error('This file is not a supported Nova conversation export.');
  }

  const { conversation } = data;
  if (
    typeof conversation.title !== 'string' ||
    !conversation.title.trim() ||
    !Array.isArray(conversation.messages) ||
    !conversation.messages.every(
      (message) =>
        message &&
        (message.role === 'user' || message.role === 'assistant') &&
        typeof message.content === 'string',
    )
  ) {
    throw new Error('The conversation file has an invalid title or messages.');
  }

  return {
    id: crypto.randomUUID(),
    title: conversation.title.trim(),
    messages: conversation.messages.map((message) => ({
      id: crypto.randomUUID(),
      role: message.role,
      content: message.content,
      createdAt: Number.isFinite(message.createdAt) ? message.createdAt : Date.now(),
      ...(typeof message.error === 'string' ? { error: message.error } : {}),
      ...(message.stopped ? { stopped: true } : {}),
      pending: false,
    })),
    updatedAt: Date.now(),
    pinned: Boolean(conversation.pinned),
    archived: false,
  };
}

export function downloadConversation(conversation, format) {
  const isJson = format === 'json';
  const content = isJson
    ? exportConversationJson(conversation)
    : exportConversationMarkdown(conversation);
  const blob = new Blob([content], {
    type: isJson ? 'application/json' : 'text/markdown',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const filename = conversation.title
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-')
    .replace(/\s+/g, '-')
    .slice(0, 80);

  link.href = url;
  link.download = `${filename || 'conversation'}.${isJson ? 'json' : 'md'}`;
  link.click();
  URL.revokeObjectURL(url);
}
