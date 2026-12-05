import { useEffect, useRef, useState } from 'react';
import { FiChevronLeft, FiChevronRight, FiFileText, FiX } from 'react-icons/fi';
import { summarizeDocument } from '../documentParser.js';

export default function DocumentViewerDialog({
  documents,
  initialDocumentIndex = 0,
  initialRef = null,
  onClose,
}) {
  const dialog = useRef(null);
  const [docIndex, setDocIndex] = useState(
    Math.min(Math.max(initialDocumentIndex, 0), Math.max(documents.length - 1, 0)),
  );
  const activeDoc = documents[docIndex] ?? documents[0];
  const sections = activeDoc?.sections?.length
    ? activeDoc.sections
    : activeDoc
      ? [{
          ref: 's1',
          label: 'Full document',
          page: null,
          title: activeDoc.name,
          startLine: null,
          endLine: null,
          content: activeDoc.content,
        }]
      : [];

  const initialSectionIndex = initialRef
    ? Math.max(sections.findIndex((s) => s.ref === initialRef), 0)
    : 0;
  const [sectionIndex, setSectionIndex] = useState(initialSectionIndex);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  const currentSection = sections[sectionIndex] ?? sections[0];

  const selectDocument = (nextIndex) => {
    setDocIndex(nextIndex);
    setSectionIndex(0);
  };

  if (!activeDoc) return null;

  return (
    <dialog
      ref={dialog}
      className="account-dialog document-dialog"
      aria-labelledby="doc-viewer-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="study-header">
        <div className="study-heading">
          <span className="study-icon" aria-hidden="true"><FiFileText /></span>
          <div>
            <h2 id="doc-viewer-title">{activeDoc.name}</h2>
            <p>{summarizeDocument(activeDoc)}{currentSection ? ` Â· Viewing ${currentSection.label}` : ''}</p>
          </div>
        </div>
        <button className="icon-btn" type="button" onClick={onClose} aria-label="Close document viewer">
          <FiX />
        </button>
      </div>

      {documents.length > 1 && (
        <div className="document-tabs" role="tablist" aria-label="Attached documents">
          {documents.map((doc, index) => (
            <button
              key={doc.id ?? `${doc.name}-${index}`}
              type="button"
              role="tab"
              aria-selected={index === docIndex}
              className={`document-tab${index === docIndex ? ' active' : ''}`}
              onClick={() => selectDocument(index)}
            >
              <span>{doc.name}</span>
              <small>{summarizeDocument(doc)}</small>
            </button>
          ))}
        </div>
      )}
    </dialog>
  );
}
