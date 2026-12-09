import { useRef } from 'react';
import { FiDownload, FiFileText, FiFolder, FiMoreHorizontal, FiShare2, FiShield } from 'react-icons/fi';

export default function WorkspaceTools({ onExport, onImport, onShare, onOpenPrivacy, canExport, canShare }) {
  const menu = useRef(null);
  const fileInput = useRef(null);

  const exportChat = (format) => {
    menu.current.hidePopover();
    onExport(format);
  };

  return <>
    <button className="icon-btn header-action" aria-label="Chat options" title="Chat options"
      popoverTarget="chat-tools">
      <FiMoreHorizontal />
    </button>
    <div id="chat-tools" ref={menu} popover="auto" className="workspace-tools">
      <button disabled={!canShare} onClick={() => {
        menu.current.hidePopover();
        onShare?.();
      }}><FiShare2 /> Share &amp; privacy</button>
      <button onClick={() => {
        menu.current.hidePopover();
        onOpenPrivacy?.();
      }}><FiShield /> Privacy &amp; data controls</button>
      <button onClick={() => {
        menu.current.hidePopover();
        fileInput.current.click();
      }}><FiFolder /> Import JSON</button>
      <button disabled={!canExport} onClick={() => exportChat('markdown')}><FiFileText /> Export Markdown</button>
      <button disabled={!canExport} onClick={() => exportChat('json')}><FiDownload /> Export JSON</button>
    </div>
    <input hidden ref={fileInput} type="file" accept=".json,application/json"
      aria-label="Import a Nova conversation JSON file"
      onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) onImport(file);
        event.target.value = '';
      }} />
  </>;
}
