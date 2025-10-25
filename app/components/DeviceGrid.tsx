import DeviceCard from './DeviceCard';
import styles from './DeviceGrid.module.css';

export interface Device {
  id: string;
  name: string;
  isOnline: boolean;
}

interface DeviceGridProps {
  devices: Device[];
  onDeviceSelect: (deviceId: string) => void;
}

export default function DeviceGrid({ devices, onDeviceSelect }: DeviceGridProps) {
  const onlineCount = devices.filter(d => d.isOnline).length;

  if (devices.length === 0) {
    return (
      <div className={styles.empty}>
        <div className={styles.emptyIcon}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <path d="m8 12 2 2 4-4"/>
          </svg>
        </div>
        <h3 className={styles.emptyTitle}>Searching for devices...</h3>
        <p className={styles.emptyText} data-testid="text-no-devices">
          Make sure other devices have this app running
          <br />
          and are connected to the internet.
        </p>
        <div className={styles.emptyLoader}>
          <div className={styles.loaderDot}></div>
          <div className={styles.loaderDot}></div>
          <div className={styles.loaderDot}></div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.headerContent}>
          <h2 className={styles.title}>Nearby Devices</h2>
          <div className={styles.count}>
            <div className={styles.countDot} />
            <span>{onlineCount} device{onlineCount !== 1 ? 's' : ''} available</span>
          </div>
        </div>
      </div>
      
      <div className={styles.grid}>
        {devices.map((device) => (
          <DeviceCard
            key={device.id}
            id={device.id}
            name={device.name}
            isOnline={device.isOnline}
            onClick={() => device.isOnline && onDeviceSelect(device.id)}
          />
        ))}
      </div>
    </div>
  );
}
