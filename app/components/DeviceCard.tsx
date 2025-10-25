import styles from './DeviceCard.module.css';

interface DeviceCardProps {
  id: string;
  name: string;
  isOnline: boolean;
  onClick: () => void;
}

export default function DeviceCard({ id, name, isOnline, onClick }: DeviceCardProps) {
  const getDeviceIcon = () => {
    const nameLower = name.toLowerCase();
    const isMobile = nameLower.includes('iphone') || 
                     nameLower.includes('phone') || 
                     nameLower.includes('android') ||
                     nameLower.includes('mobile');
    
    if (isMobile) {
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="2" width="14" height="20" rx="2" ry="2"/>
          <line x1="12" y1="18" x2="12.01" y2="18"/>
        </svg>
      );
    }
    
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
        <line x1="8" y1="21" x2="16" y2="21"/>
        <line x1="12" y1="17" x2="12" y2="21"/>
      </svg>
    );
  };

  return (
    <div
      className={`${styles.card} ${!isOnline ? styles.offline : ''}`}
      onClick={onClick}
      data-testid={`card-device-${id}`}
    >
      <div className={styles.iconContainer}>
        <div className={styles.icon}>
          {getDeviceIcon()}
        </div>
        
        <div 
          className={`${styles.statusBadge} ${isOnline ? styles.online : styles.offline}`} 
          data-testid={`status-device-${id}`}
        />
      </div>
      
      <div className={styles.name} data-testid={`text-device-name-${id}`}>
        {name}
      </div>
    </div>
  );
}
