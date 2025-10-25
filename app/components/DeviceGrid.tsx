import DeviceCard from './DeviceCard';

export interface Device {
  id: string;
  name: string;
  isOnline: boolean;
}

interface DeviceGridProps {
  devices: Device[];
  selectedDeviceId: string | null;
  onDeviceSelect: (deviceId: string) => void;
}

export default function DeviceGrid({ devices, selectedDeviceId, onDeviceSelect }: DeviceGridProps) {
  if (devices.length === 0) {
    return (
      <div className="empty-state">
        <svg className="empty-state-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10"/>
          <line x1="12" y1="8" x2="12" y2="12"/>
          <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
        <div className="empty-state-text" data-testid="text-no-devices">
          No devices found nearby.<br />
          Make sure other devices are running AirDrop.
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="section-header">
        <div className="section-title">Nearby Devices</div>
        <div className="section-subtitle">
          {devices.filter(d => d.isOnline).length} device{devices.filter(d => d.isOnline).length !== 1 ? 's' : ''} available
        </div>
      </div>
      
      <div className="device-grid">
        {devices.map(device => (
          <DeviceCard
            key={device.id}
            id={device.id}
            name={device.name}
            isOnline={device.isOnline}
            isSelected={selectedDeviceId === device.id}
            onClick={() => device.isOnline && onDeviceSelect(device.id)}
          />
        ))}
      </div>
    </>
  );
}
