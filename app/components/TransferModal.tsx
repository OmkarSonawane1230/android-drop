'use client';

import { useEffect, useState } from 'react';

interface TransferModalProps {
  isOpen: boolean;
  fileName: string;
  fileSize: number;
  progress: number;
  speed: number;
  onCancel: () => void;
}

export default function TransferModal({ 
  isOpen, 
  fileName, 
  fileSize, 
  progress, 
  speed,
  onCancel 
}: TransferModalProps) {
  const [displayProgress, setDisplayProgress] = useState(0);
  
  useEffect(() => {
    setDisplayProgress(progress);
  }, [progress]);

  if (!isOpen) return null;

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  const formatSpeed = (bytesPerSecond: number) => {
    return formatBytes(bytesPerSecond) + '/s';
  };

  const getFileIcon = () => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext || '')) {
      return (
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
          <circle cx="8.5" cy="8.5" r="1.5"/>
          <polyline points="21 15 16 10 5 21"/>
        </svg>
      );
    }
    if (['mp4', 'mov', 'avi', 'mkv'].includes(ext || '')) {
      return (
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="23 7 16 12 23 17 23 7"/>
          <rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>
        </svg>
      );
    }
    return (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/>
        <polyline points="13 2 13 9 20 9"/>
      </svg>
    );
  };

  return (
    <div className="modal-overlay" onClick={onCancel} data-testid="modal-transfer">
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="progress-container">
          <div className="file-preview">
            <div className="file-thumbnail">
              {getFileIcon()}
            </div>
            <div className="file-info">
              <div className="file-name" data-testid="text-filename">
                {fileName}
              </div>
              <div className="file-size" data-testid="text-filesize">
                {formatBytes(fileSize)}
              </div>
            </div>
          </div>
          
          <div>
            <div className="progress-bar-container">
              <div 
                className="progress-bar" 
                style={{ width: `${displayProgress}%` }}
                data-testid="progress-bar"
              />
            </div>
            <div className="progress-stats">
              <span data-testid="text-progress-percent">{Math.round(displayProgress)}%</span>
              <span data-testid="text-transfer-speed">{formatSpeed(speed)}</span>
            </div>
          </div>
          
          <button 
            className="btn btn-secondary" 
            onClick={onCancel}
            style={{ width: '100%' }}
            data-testid="button-cancel-transfer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
