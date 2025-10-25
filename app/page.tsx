'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Header from '@/app/components/Header';
import DropZone from '@/app/components/DropZone';
import DeviceGrid, { Device } from '@/app/components/DeviceGrid';
import TransferModal from '@/app/components/TransferModal';
import Toast from '@/app/components/Toast';
import StatusBar from '@/app/components/StatusBar';
import Footer from '@/app/components/Footer';
import AcceptTransferDialog from '@/app/components/AcceptTransferDialog';
import { PageSkeleton } from '@/app/components/SkeletonLoader';
import { WebRTCManager, TransferProgress } from '@/lib/webrtc';

export default function Home() {
  const [deviceName, setDeviceName] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<string | null>(null);
  const [isTransferring, setIsTransferring] = useState(false);
  const [transferProgress, setTransferProgress] = useState(0);
  const [transferSpeed, setTransferSpeed] = useState(0);
  const [currentFileName, setCurrentFileName] = useState('');
  const [currentFileSize, setCurrentFileSize] = useState(0);
  const [nearbyDevices, setNearbyDevices] = useState<Device[]>([]);
  const [connectionStatus, setConnectionStatus] = useState('Connecting...');
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info'; visible: boolean }>({
    message: '',
    type: 'info',
    visible: false,
  });
  const [incomingTransfer, setIncomingTransfer] = useState<{
    fromPeer: string;
    files: Array<{fileName: string, fileSize: number}>;
    accept: () => void;
    reject: () => void;
  } | null>(null);

  const webrtcManager = useRef<WebRTCManager | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('deviceName');
    const name = saved || `Device-${Math.random().toString(36).substring(2, 7)}`;
    setDeviceName(name);
  }, []);

  const handlePeersUpdate = useCallback((peers: Device[]) => {
    // Only show online devices - filter out inactive/stale peers
    const onlineDevices = peers.filter(peer => peer.isOnline);
    setNearbyDevices(onlineDevices);
    setIsLoading(false);
  }, []);

  const handleConnectionStatus = useCallback((status: string, connected: boolean) => {
    setConnectionStatus(status);
    setIsConnected(connected);
    if (connected) {
      setIsLoading(false);
    }
  }, []);

  const handleTransferProgress = useCallback((progress: TransferProgress) => {
    const percent = (progress.transferred / progress.fileSize) * 100;
    setTransferProgress(Math.min(percent, 100));
    setTransferSpeed(progress.speed);
    setCurrentFileName(progress.fileName);
    setCurrentFileSize(progress.fileSize);
  }, []);

  const handleFileReceived = useCallback((blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showToast(`Received file: ${fileName}`, 'success');
    setIsTransferring(false);
    setTransferProgress(0);
  }, []);

  const handleIncomingTransfer = useCallback((
    fromPeer: string,
    files: Array<{fileName: string, fileSize: number}>,
    accept: () => void,
    reject: () => void
  ) => {
    setIncomingTransfer({ fromPeer, files, accept, reject });
  }, []);

  useEffect(() => {
    if (!deviceName) return;

    const manager = new WebRTCManager(deviceName);
    webrtcManager.current = manager;

    manager.onPeersUpdate(handlePeersUpdate);
    manager.onConnectionStatus(handleConnectionStatus);
    manager.onTransferProgress(handleTransferProgress);
    manager.onFileReceived(handleFileReceived);
    manager.onIncomingTransfer(handleIncomingTransfer);

    manager.connect()
      .then(() => {
        console.log('Connected to signaling server');
        setTimeout(() => manager.requestPeers(), 500);
      })
      .catch((error) => {
        console.error('Failed to connect:', error);
        showToast('Failed to connect to server', 'error');
        setIsLoading(false);
      });

    return () => {
      manager.disconnect();
    };
  }, [deviceName, handlePeersUpdate, handleConnectionStatus, handleTransferProgress, handleFileReceived, handleIncomingTransfer]);

  useEffect(() => {
    if (deviceName) {
      localStorage.setItem('deviceName', deviceName);
      if (webrtcManager.current) {
        webrtcManager.current.updatePeerName(deviceName);
      }
    }
  }, [deviceName]);

  const handleFilesSelected = async (files: File[]) => {
    if (files.length === 0) return;

    setSelectedFiles(files);
    console.log('Files selected:', files);
    
    if (files.length > 0) {
      showToast(`${files.length} file${files.length > 1 ? 's' : ''} selected`, 'success');
    }
  };

  const handleDeviceSelect = async (deviceId: string) => {
    setSelectedDevice(deviceId);
    console.log('Device selected:', deviceId);
    
    if (selectedFiles.length === 0) {
      showToast('Please select files to transfer first', 'info');
      return;
    }

    if (!webrtcManager.current) {
      showToast('Connection not ready. Please wait...', 'error');
      return;
    }

    if (!isConnected) {
      showToast('Not connected to server. Please check your connection.', 'error');
      return;
    }

    try {
      setIsTransferring(true);
      setTransferProgress(0);
      setTransferSpeed(0);
      setCurrentFileName(selectedFiles[0]?.name || '');
      setCurrentFileSize(selectedFiles[0]?.size || 0);
      
      await webrtcManager.current.sendFiles(deviceId, selectedFiles);
      
      const message = selectedFiles.length > 1 
        ? `Successfully sent ${selectedFiles.length} files!` 
        : 'Transfer completed successfully!';
      showToast(message, 'success');
      setSelectedFiles([]);
      setSelectedDevice(null);
      
      setTimeout(() => {
        setIsTransferring(false);
        setTransferProgress(0);
        setTransferSpeed(0);
        setCurrentFileName('');
        setCurrentFileSize(0);
      }, 800);
      
    } catch (error) {
      console.error('Transfer failed:', error);
      const errorMessage = error instanceof Error ? error.message : 'Transfer failed';
      showToast(`Transfer failed: ${errorMessage}`, 'error');
      setIsTransferring(false);
      setTransferProgress(0);
      setTransferSpeed(0);
      setCurrentFileName('');
      setCurrentFileSize(0);
    }
  };

  const handleCancelTransfer = () => {
    if (webrtcManager.current) {
      webrtcManager.current.cancelTransfer();
    }
    setIsTransferring(false);
    setTransferProgress(0);
    setCurrentFileName('');
    setCurrentFileSize(0);
    showToast('Transfer cancelled', 'info');
  };

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ message, type, visible: true });
  };

  const hideToast = () => {
    setToast(prev => ({ ...prev, visible: false }));
  };

  const handleAcceptTransfer = () => {
    if (incomingTransfer) {
      const firstFile = incomingTransfer.files[0];
      setCurrentFileName(firstFile?.fileName || '');
      setCurrentFileSize(firstFile?.fileSize || 0);
      setIsTransferring(true);
      incomingTransfer.accept();
      setIncomingTransfer(null);
      showToast('Transfer accepted', 'success');
    }
  };

  const handleRejectTransfer = () => {
    if (incomingTransfer) {
      incomingTransfer.reject();
      setIncomingTransfer(null);
      showToast('Transfer rejected', 'info');
    }
  };

  if (isLoading) {
    return <PageSkeleton />;
  }

  return (
    <div className="app-container">
      <Header 
        deviceName={deviceName}
        onDeviceNameChange={setDeviceName}
      />
      
      <main className="main-content">
        <DropZone onFilesSelected={handleFilesSelected} />
        
        {selectedFiles.length > 0 && (
          <div style={{ marginTop: '24px', textAlign: 'center' }}>
            <div style={{ fontSize: '14px', color: 'var(--color-text-secondary)', marginBottom: '8px' }}>
              {selectedFiles.length} file{selectedFiles.length > 1 ? 's' : ''} ready to send
            </div>
            <div style={{ fontSize: '12px', color: 'var(--color-text-tertiary)' }}>
              {selectedFiles.map(f => f.name).join(', ')}
            </div>
          </div>
        )}
        
        <DeviceGrid
          devices={nearbyDevices}
          onDeviceSelect={handleDeviceSelect}
        />
      </main>
      
      <StatusBar 
        status={connectionStatus}
        isConnected={isConnected}
      />

      <Footer
        developerName="Your Name"
        developerRole="Full Stack Developer"
        version="0.1.0"
        githubUrl="https://github.com/yourusername"
        linkedinUrl="https://linkedin.com/in/yourusername"
      />
      
      <TransferModal
        isOpen={isTransferring}
        fileName={currentFileName || 'file.zip'}
        fileSize={currentFileSize || 0}
        progress={transferProgress}
        speed={transferSpeed}
        onCancel={handleCancelTransfer}
      />
      
      <Toast
        message={toast.message}
        type={toast.type}
        isVisible={toast.visible}
        onClose={hideToast}
      />

      <AcceptTransferDialog
        isOpen={incomingTransfer !== null}
        fromPeer={incomingTransfer?.fromPeer || ''}
        files={incomingTransfer?.files || []}
        onAccept={handleAcceptTransfer}
        onReject={handleRejectTransfer}
      />
    </div>
  );
}
