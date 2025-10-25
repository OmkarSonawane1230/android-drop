'use client';

import { useEffect, useState } from 'react';
import styles from './TransferModal.module.css';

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
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext || '')) {
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
          <circle cx="8.5" cy="8.5" r="1.5"/>
          <polyline points="21 15 16 10 5 21"/>
        </svg>
      );
    }
    if (['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext || '')) {
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="23 7 16 12 23 17 23 7"/>
          <rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>
        </svg>
      );
    }
    if (['pdf', 'doc', 'docx'].includes(ext || '')) {
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
          <polyline points="14 2 14 8 20 8"/>
          <line x1="16" y1="13" x2="8" y2="13"/>
          <line x1="16" y1="17" x2="8" y2="17"/>
          <polyline points="10 9 9 9 8 9"/>
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/>
        <polyline points="13 2 13 9 20 9"/>
      </svg>
    );
  };

  return (
    <div className={styles.overlay} onClick={onCancel} data-testid="modal-transfer">
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h3 className={styles.title}>Transferring File</h3>
          <button className={styles.closeButton} onClick={onCancel} aria-label="Close">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <div className={styles.content}>
          <div className={styles.filePreview}>
            <div className={styles.fileIcon}>
              {getFileIcon()}
            </div>
            <div className={styles.fileInfo}>
              <div className={styles.fileName} data-testid="text-filename">
                {fileName}
              </div>
              <div className={styles.fileSize} data-testid="text-filesize">
                {formatBytes(fileSize)}
              </div>
            </div>
          </div>

          <div className={styles.progressSection}>
            <div className={styles.progressBar}>
              <div 
                className={styles.progressFill} 
                style={{ width: `${displayProgress}%` }}
                data-testid="progress-bar"
              >
                <div className={styles.progressGlow}></div>
              </div>
            </div>
            
            <div className={styles.stats}>
              <div className={styles.stat}>
                <span className={styles.statLabel}>Progress</span>
                <span className={styles.statValue} data-testid="text-progress-percent">
                  {Math.round(displayProgress)}%
                </span>
              </div>
              <div className={styles.stat}>
                <span className={styles.statLabel}>Speed</span>
                <span className={styles.statValue} data-testid="text-transfer-speed">
                  {formatSpeed(speed)}
                </span>
              </div>
            </div>
          </div>

          <button 
            className={styles.cancelButton} 
            onClick={onCancel}
            data-testid="button-cancel-transfer"
          >
            Cancel Transfer
          </button>
        </div>
      </div>
    </div>
  );
}
