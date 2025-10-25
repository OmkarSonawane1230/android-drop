'use client';

import { useState, useEffect, useRef } from 'react';
import Header from '@/app/components/Header';
import DropZone from '@/app/components/DropZone';
import DeviceGrid, { Device } from '@/app/components/DeviceGrid';
import TransferModal from '@/app/components/TransferModal';
import Toast from '@/app/components/Toast';
import StatusBar from '@/app/components/StatusBar';
import { WebRTCManager, TransferProgress } from '@/lib/webrtc';

export default function Home() {
  const [deviceName, setDeviceName] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<string | null>(null);
  const [isTransferring, setIsTransferring] = useState(false);
  const [transferProgress, setTransferProgress] = useState(0);
  const [transferSpeed, setTransferSpeed] = useState(0);
  const [nearbyDevices, setNearbyDevices] = useState<Device[]>([]);
  const [connectionStatus, setConnectionStatus] = useState('Connecting...');
  const [isConnected, setIsConnected] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info'; visible: boolean }>({
    message: '',
    type: 'info',
    visible: false,
  });

  const webrtcManager = useRef<WebRTCManager | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('deviceName');
    const name = saved || `Device-${Math.random().toString(36).substring(2, 7)}`;
    setDeviceName(name);
  }, []);

  useEffect(() => {
    if (!deviceName) return;

    const manager = new WebRTCManager(deviceName);
    webrtcManager.current = manager;

    manager.onPeersUpdate((peers) => {
      setNearbyDevices(peers);
    });

    manager.onConnectionStatus((status, connected) => {
      setConnectionStatus(status);
      setIsConnected(connected);
    });

    manager.onTransferProgress((progress: TransferProgress) => {
      const percent = (progress.transferred / progress.fileSize) * 100;
      setTransferProgress(Math.min(percent, 100));
      setTransferSpeed(progress.speed);
    });

    manager.onFileReceived((blob: Blob, fileName: string) => {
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
    });

    manager.connect()
      .then(() => {
        console.log('Connected to signaling server');
        setTimeout(() => manager.requestPeers(), 500);
      })
      .catch((error) => {
        console.error('Failed to connect:', error);
        showToast('Failed to connect to server', 'error');
      });

    return () => {
      manager.disconnect();
    };
  }, [deviceName]);

  useEffect(() => {
    if (deviceName) {
      localStorage.setItem('deviceName', deviceName);
      if (webrtcManager.current) {
        webrtcManager.current.updatePeerName(deviceName);
      }
    }
  }, [deviceName]);

  const handleFilesSelected = (files: File[]) => {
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
      
      // For now, send the first file
      const file = selectedFiles[0];
      await webrtcManager.current.sendFile(deviceId, file);
      
      // Transfer completed successfully
      showToast('Transfer completed successfully!', 'success');
      setSelectedFiles([]);
      setSelectedDevice(null);
      
      // Small delay before closing modal
      setTimeout(() => {
        setIsTransferring(false);
        setTransferProgress(0);
        setTransferSpeed(0);
      }, 800);
      
    } catch (error) {
      console.error('Transfer failed:', error);
      const errorMessage = error instanceof Error ? error.message : 'Transfer failed';
      showToast(`Transfer failed: ${errorMessage}`, 'error');
      setIsTransferring(false);
      setTransferProgress(0);
      setTransferSpeed(0);
    }
  };

  const handleCancelTransfer = () => {
    setIsTransferring(false);
    setTransferProgress(0);
    showToast('Transfer cancelled', 'info');
  };

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ message, type, visible: true });
  };

  const hideToast = () => {
    setToast(prev => ({ ...prev, visible: false }));
  };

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
            <div style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '8px' }}>
              {selectedFiles.length} file{selectedFiles.length > 1 ? 's' : ''} ready to send
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>
              {selectedFiles.map(f => f.name).join(', ')}
            </div>
          </div>
        )}
        
        <DeviceGrid
          devices={nearbyDevices}
          selectedDeviceId={selectedDevice}
          onDeviceSelect={handleDeviceSelect}
        />
      </main>
      
      <StatusBar 
        status={connectionStatus}
        isConnected={isConnected}
      />
      
      <TransferModal
        isOpen={isTransferring}
        fileName={selectedFiles[0]?.name || 'file.zip'}
        fileSize={selectedFiles[0]?.size || 0}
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
    </div>
  );
}
