'use client';

import styles from './AcceptTransferDialog.module.css';

interface AcceptTransferDialogProps {
  isOpen: boolean;
  fromPeer: string;
  files: Array<{fileName: string, fileSize: number}>;
  onAccept: () => void;
  onReject: () => void;
}

export default function AcceptTransferDialog({
  isOpen,
  fromPeer,
  files,
  onAccept,
  onReject,
}: AcceptTransferDialogProps) {
  if (!isOpen) return null;

  const formatSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  };

  const totalSize = files.reduce((sum, file) => sum + file.fileSize, 0);

  return (
    <div className={styles.overlay} onClick={onReject}>
      <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <div className={styles.icon}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="7 10 12 15 17 10"/>
              <line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
          </div>

          <div>
            <h2 className={styles.title}>Incoming Transfer</h2>
            <p className={styles.subtitle}>
              <strong>{fromPeer}</strong> wants to send you {files.length > 1 ? `${files.length} files` : 'a file'}
            </p>
          </div>
        </div>

        <div className={styles.fileList}>
          {files.map((file, index) => (
            <div key={index} className={styles.fileItem}>
              <div className={styles.fileItemIcon}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/>
                  <polyline points="13 2 13 9 20 9"/>
                </svg>
              </div>
              <div className={styles.fileItemInfo}>
                <div className={styles.fileItemName}>{file.fileName}</div>
                <div className={styles.fileItemSize}>{formatSize(file.fileSize)}</div>
              </div>
            </div>
          ))}
          {files.length > 1 && (
            <div className={styles.totalSize}>
              <span>Total</span>
              <span>{formatSize(totalSize)}</span>
            </div>
          )}
        </div>

        <div className={styles.actions}>
          <button className={styles.rejectButton} onClick={onReject}>
            Decline
          </button>
          <button className={styles.acceptButton} onClick={onAccept}>
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
