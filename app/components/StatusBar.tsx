import styles from './StatusBar.module.css';

interface StatusBarProps {
  status: string;
  isConnected: boolean;
}

export default function StatusBar({ status, isConnected }: StatusBarProps) {
  return (
    <div className={styles.statusBar} data-testid="status-bar">
      <div className={styles.content}>
        <div className={styles.indicator}>
          <div className={`${styles.dot} ${isConnected ? styles.connected : ''}`} data-testid={isConnected ? "status-dot-connected" : "status-dot"} />
          <span className={styles.text} data-testid="text-status">{status}</span>
        </div>
        
        <div className={styles.badge}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
            <path d="M2 12h20"/>
          </svg>
          <span>WebRTC</span>
        </div>
      </div>
    </div>
  );
}
