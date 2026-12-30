export const ROOT_BRANCH_ANCHOR = '__root__';

function clearPendingFlags(message) {
  if (!message || typeof message !== 'object') return message;
  return {
    ...message,
    pending: false,
    ...(message.comparison
      ? {
          comparison: {
            ...message.comparison,
            branches: (message.comparison.branches ?? []).map((branch) => ({ ...branch, pending: false })),
          },
        }
      : {}),
  };
}

/** Returns the parent message ID acting as anchor for branches starting at splitIndex. */
export function getBranchAnchorId(messages = [], splitIndex = 0) {
  if (splitIndex <= 0) return ROOT_BRANCH_ANCHOR;
  return messages[splitIndex - 1]?.id ?? ROOT_BRANCH_ANCHOR;
}

/** Returns branch switcher metadata for message at `index`, or null when unbranched. */
export function getBranchMetaForIndex(branches, messages = [], index = 0) {
  if (!branches || typeof branches !== 'object') return null;
  const anchorId = getBranchAnchorId(messages, index);
  const entry = branches[anchorId];
  if (!entry || !Array.isArray(entry.tails) || entry.tails.length <= 1) {
    return null;
  }
  const total = entry.tails.length;
  const activeIndex = Math.min(Math.max(entry.activeIndex ?? 0, 0), total - 1);
  return {
    anchorId,
    splitIndex: index,
    activeIndex,
    total,
  };
}

/** Clones messages up through `throughIndex` into an independent sidebar conversation fork. */
export function createForkedConversation(sourceConversation, throughIndex) {
  if (!sourceConversation?.messages?.length) return null;
  const clamped = Math.min(Math.max(throughIndex, 0), sourceConversation.messages.length - 1);
  const clonedMessages = sourceConversation.messages
    .slice(0, clamped + 1)
    .map((m) => ({
      ...clearPendingFlags(m),
      id: crypto.randomUUID(),
    }));
  const cleanTitle = (sourceConversation.title || 'New chat').replace(/\s+\(Fork(?:\s+\d+)?\)$/, '');
  const title = `${cleanTitle} (Fork)`;
  const forkedAtMessage = sourceConversation.messages[clamped];

  return {
    id: crypto.randomUUID(),
    title,
    messages: clonedMessages,
    updatedAt: Date.now(),
    pinned: false,
    archived: false,
    forkedFrom: {
      conversationId: sourceConversation.id,
      title: sourceConversation.title || 'New chat',
      messageId: forkedAtMessage?.id ?? null,
    },
  };
}

/** Clears stale `pending: true` states inside persisted inactive branch tails. */
export function sanitizeConversationBranches(branches) {
  if (!branches || typeof branches !== 'object') return undefined;
  const cleaned = {};
  for (const [anchorId, entry] of Object.entries(branches)) {
    if (!entry || !Array.isArray(entry.tails)) continue;
    cleaned[anchorId] = {
      activeIndex: Number.isInteger(entry.activeIndex) ? entry.activeIndex : 0,
      tails: entry.tails.map((tail) => (Array.isArray(tail) ? tail.map(clearPendingFlags) : [])),
    };
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

/**
 * Losslessly archives the existing tail starting at `splitIndex` before activating `replacementTail`.
 */
export function archiveAndStartBranch(conversation, splitIndex, replacementTail = []) {
  if (!conversation) return conversation;
  const messages = conversation.messages ?? [];
  const boundedSplit = Math.min(Math.max(splitIndex, 0), messages.length);
  const currentTail = messages.slice(boundedSplit);

  if (currentTail.length === 0) {
    return {
      ...conversation,
      messages: [...messages.slice(0, boundedSplit), ...replacementTail],
    };
  }

  const anchorId = getBranchAnchorId(messages, boundedSplit);
  const existing = conversation.branches?.[anchorId];
  const tails = existing?.tails ? existing.tails.map((tail) => [...tail]) : [currentTail];
  if (existing?.tails) {
    const prevActive = Math.min(Math.max(existing.activeIndex ?? 0, 0), tails.length - 1);
    tails[prevActive] = currentTail;
  }

  const nextActiveIndex = tails.length;
  tails.push(replacementTail);

  return {
    ...conversation,
    messages: [...messages.slice(0, boundedSplit), ...replacementTail],
    branches: {
      ...(conversation.branches ?? {}),
      [anchorId]: {
        activeIndex: nextActiveIndex,
        tails,
      },
    },
  };
}

/**
 * Saves the current live tail at `splitIndex` and restores the requested sibling branch tail.
 */
export function switchConversationBranch(conversation, splitIndex, targetBranchIndex) {
  if (!conversation?.branches) return conversation;
  const messages = conversation.messages ?? [];
  const boundedSplit = Math.min(Math.max(splitIndex, 0), messages.length);
  const anchorId = getBranchAnchorId(messages, boundedSplit);
  const entry = conversation.branches[anchorId];
  if (!entry || !Array.isArray(entry.tails) || entry.tails.length <= 1) {
    return conversation;
  }

  const total = entry.tails.length;
  const nextIndex = Math.min(Math.max(targetBranchIndex, 0), total - 1);
  const prevIndex = Math.min(Math.max(entry.activeIndex ?? 0, 0), total - 1);
  if (nextIndex === prevIndex) return conversation;

  const nextTails = entry.tails.map((tail) => [...tail]);
  nextTails[prevIndex] = messages.slice(boundedSplit);
  const targetTail = nextTails[nextIndex] ?? [];

  return {
    ...conversation,
    messages: [...messages.slice(0, boundedSplit), ...targetTail],
    branches: {
      ...conversation.branches,
      [anchorId]: {
        activeIndex: nextIndex,
        tails: nextTails,
      },
    },
  };
}
