import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_PERSONA_ID,
  loadActivePersonaId,
  loadPersonas,
  normalizePersona,
  restoreStarterPersonas,
  saveActivePersonaId,
  savePersonas,
  sortPersonas,
} from './personas.js';

export function usePersonas() {
  const [personas, setPersonas] = useState(loadPersonas);
  const [activePersonaId, setActivePersonaId] = useState(loadActivePersonaId);

  useEffect(() => {
    savePersonas(personas);
  }, [personas]);

  useEffect(() => {
    saveActivePersonaId(activePersonaId);
  }, [activePersonaId]);

  const activePersona = useMemo(
    () => personas.find((p) => p.id === activePersonaId)
      ?? personas.find((p) => p.id === DEFAULT_PERSONA_ID)
      ?? personas[0],
    [personas, activePersonaId],
  );

  const selectPersona = useCallback((id) => {
    setActivePersonaId(id || DEFAULT_PERSONA_ID);
  }, []);

  const addPersona = useCallback((draft) => {
    const created = normalizePersona({
      ...draft,
      id: `persona-${crypto.randomUUID()}`,
      isDefault: false,
      isStarter: false,
      updatedAt: Date.now(),
    });
    if (!created) return null;
    setPersonas((list) => sortPersonas([created, ...list]));
    setActivePersonaId(created.id);
    return created;
  }, []);

  const updatePersona = useCallback((id, patch) => {
    let updated = null;
    setPersonas((list) =>
      sortPersonas(
        list.map((item) => {
          if (item.id !== id) return item;
          const next = normalizePersona({
            ...item,
            ...patch,
            id: item.id,
            isDefault: item.isDefault,
            isStarter: item.isStarter,
            updatedAt: Date.now(),
          });
          if (next) updated = next;
          return next ?? item;
        }),
      ),
    );
    return updated;
  }, []);

  const duplicatePersona = useCallback((source) => {
    if (!source) return null;
    const copy = normalizePersona({
      ...source,
      id: `persona-${crypto.randomUUID()}`,
      name: `${source.name} (Copy)`,
      isDefault: false,
      isStarter: false,
      updatedAt: Date.now(),
    });
    if (!copy) return null;
    setPersonas((list) => sortPersonas([copy, ...list]));
    return copy;
  }, []);

  const deletePersona = useCallback((id) => {
    if (id === DEFAULT_PERSONA_ID) return;
    setPersonas((list) => list.filter((item) => item.id !== id));
    setActivePersonaId((current) => (current === id ? DEFAULT_PERSONA_ID : current));
  }, []);

  const restoreStarters = useCallback(() => {
    setPersonas((list) => restoreStarterPersonas(list));
  }, []);

  return {
    personas,
    activePersona,
    activePersonaId: activePersona?.id ?? DEFAULT_PERSONA_ID,
    selectPersona,
    addPersona,
    updatePersona,
    duplicatePersona,
    deletePersona,
    restoreStarters,
  };
}
