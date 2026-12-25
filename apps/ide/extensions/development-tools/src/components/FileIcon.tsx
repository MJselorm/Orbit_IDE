import React from 'react';
import { FileText, Info } from 'lucide-react';

interface FileIconProps {
  filename: string;
}

export const FileIcon: React.FC<FileIconProps> = ({ filename }) => {
  if (filename.endsWith('.py')) {
    return (
      <span className="ficon py" title="Python">
        py
      </span>
    );
  }
  if (filename.endsWith('.md')) {
    return (
      <span className="ficon md" title="Markdown">
        <Info size={13} strokeWidth={1.9} />
      </span>
    );
  }
  if (filename.endsWith('.ts') || filename.endsWith('.tsx')) {
    return (
      <span className="ficon ts" title="TypeScript">
        TS
      </span>
    );
  }
  if (filename.endsWith('.json')) {
    return (
      <span className="ficon json" title="JSON">
        {'{}'}
      </span>
    );
  }
  return (
    <span className="ficon txt">
      <FileText size={13} strokeWidth={1.7} />
    </span>
  );
};
