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

