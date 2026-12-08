import { useCallback, useEffect, useState } from 'react';
import {
  loadPromptLibrary,
  normalizeTemplate,
  restoreStarterTemplates,
  savePromptLibrary,
  sortPromptTemplates,
} from './promptLibrary.js';

export function usePromptLibrary() {
  const [templates, setTemplates] = useState(loadPromptLibrary);

  useEffect(() => {
    savePromptLibrary(templates);
  }, [templates]);

  const addTemplate = useCallback((draft) => {
    const created = normalizeTemplate({
      ...draft,
      id: crypto.randomUUID(),
      updatedAt: Date.now(),
      usageCount: 0,
    });
    if (!created) return null;
    setTemplates((list) => sortPromptTemplates([created, ...list]));
    return created;
  }, []);

  const updateTemplate = useCallback((id, patch) => {
    setTemplates((list) =>
      sortPromptTemplates(
        list.map((item) => {
          if (item.id !== id) return item;
          return normalizeTemplate({ ...item, ...patch, id, updatedAt: Date.now() }) ?? item;
        }),
      ),
    );
  }, []);

  const deleteTemplate = useCallback((id) => {
    setTemplates((list) => list.filter((item) => item.id !== id));
  }, []);

  const togglePinTemplate = useCallback((id) => {
    setTemplates((list) =>
      sortPromptTemplates(
        list.map((item) => (item.id === id ? { ...item, pinned: !item.pinned } : item)),
      ),
    );
  }, []);

  const recordTemplateUse = useCallback((id) => {
    setTemplates((list) =>
      list.map((item) =>
        item.id === id ? { ...item, usageCount: (item.usageCount ?? 0) + 1 } : item,
      ),
    );
  }, []);

  const restoreStarters = useCallback(() => {
    setTemplates((list) => restoreStarterTemplates(list));
  }, []);

  return {
    templates,
    addTemplate,
    updateTemplate,
    deleteTemplate,
    togglePinTemplate,
    recordTemplateUse,
    restoreStarters,
  };
}
