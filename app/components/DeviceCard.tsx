interface DeviceCardProps {
  id: string;
  name: string;
  isOnline: boolean;
  isSelected?: boolean;
  onClick: () => void;
}

export default function DeviceCard({ id, name, isOnline, isSelected, onClick }: DeviceCardProps) {
  const getDeviceIcon = () => {
    const nameLower = name.toLowerCase();
    if (nameLower.includes('iphone') || nameLower.includes('phone')) {
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="2" width="14" height="20" rx="2" ry="2"/>
          <line x1="12" y1="18" x2="12.01" y2="18"/>
        </svg>
      );
    }
    if (nameLower.includes('ipad') || nameLower.includes('tablet')) {
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="2" width="16" height="20" rx="2" ry="2"/>
          <line x1="12" y1="18" x2="12.01" y2="18"/>
        </svg>
      );
    }
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
        <line x1="8" y1="21" x2="16" y2="21"/>
        <line x1="12" y1="17" x2="12" y2="21"/>
      </svg>
    );
  };

  return (
    <div
      className={`device-card ${isSelected ? 'selected' : ''}`}
      onClick={onClick}
      data-testid={`card-device-${id}`}
    >
      <div className={`device-status ${isOnline ? 'online' : 'offline'}`} data-testid={`status-device-${id}`} />
      
      <div className="device-avatar">
        {getDeviceIcon()}
      </div>
      
      <div className="device-name" data-testid={`text-device-name-${id}`}>
        {name}
      </div>
    </div>
  );
}
