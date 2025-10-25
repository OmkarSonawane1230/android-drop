interface StatusBarProps {
  status: string;
  isConnected: boolean;
}

export default function StatusBar({ status, isConnected }: StatusBarProps) {
  return (
    <div className="status-bar" data-testid="status-bar">
      {isConnected && <div className="status-dot" data-testid="status-dot-connected" />}
      <span data-testid="text-status">{status}</span>
    </div>
  );
}
