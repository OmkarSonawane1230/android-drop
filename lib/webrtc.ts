import { FirestoreSignaling, SignalMessage } from './firestore-signaling';

// WebRTC configuration - using public STUN servers for better connectivity
const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
];

const CHUNK_SIZE = 16384; // 16KB chunks for file transfer

export interface Peer {
  id: string;
  name: string;
  isOnline: boolean;
}

export interface TransferProgress {
  fileName: string;
  fileSize: number;
  transferred: number;
  speed: number;
}

export class WebRTCManager {
  private signaling: FirestoreSignaling;
  private peerId: string;
  private peerName: string;
  private peers: Map<string, Peer> = new Map();
  private connections: Map<string, RTCPeerConnection> = new Map();
  private dataChannels: Map<string, RTCDataChannel> = new Map();
  
  private onPeersUpdateCallback?: (peers: Peer[]) => void;
  private onConnectionStatusCallback?: (status: string, isConnected: boolean) => void;
  private onTransferProgressCallback?: (progress: TransferProgress) => void;
  private onFileReceivedCallback?: (file: Blob, fileName: string) => void;
  private onIncomingTransferCallback?: (fromPeer: string, files: Array<{fileName: string, fileSize: number}>, accept: () => void, reject: () => void) => void;
  
  // File transfer state
  private receivingFile: {
    chunks: ArrayBuffer[];
    fileName: string;
    fileSize: number;
    received: number;
    startTime: number;
  } | null = null;

  // Pending transfer request
  private pendingTransfer: {
    files: Array<{fileName: string, fileSize: number}>;
    fromPeerId: string;
    accepted: boolean;
    receivedCount: number;
  } | null = null;

  // Transfer cancellation flag - scoped per send operation
  private cancelCurrentSend: boolean = false;
  private currentSendPeerId: string | null = null;

  constructor(peerName: string) {
    this.peerId = this.getOrCreatePeerId();
    this.peerName = peerName;
    this.signaling = new FirestoreSignaling(this.peerId, peerName);
    this.setupSignalingHandlers();
  }

  private getOrCreatePeerId(): string {
    // Check if we have a saved peer ID
    if (typeof window !== 'undefined') {
      const savedPeerId = localStorage.getItem('peerId');
      if (savedPeerId) {
        return savedPeerId;
      }
    }
    
    // Generate new peer ID
    const newPeerId = `peer-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    
    // Save it
    if (typeof window !== 'undefined') {
      localStorage.setItem('peerId', newPeerId);
    }
    
    return newPeerId;
  }

  private setupSignalingHandlers(): void {
    // Handle incoming signals
    this.signaling.onSignal((message: SignalMessage) => {
      this.handleSignalMessage(message);
    });

    // Handle peer updates
    this.signaling.onPeersUpdate((peers: Peer[]) => {
      this.peers.clear();
      peers.forEach(peer => {
        if (peer.id !== this.peerId) {
          this.peers.set(peer.id, peer);
        }
      });
      this.onPeersUpdateCallback?.(Array.from(this.peers.values()));
    });

    // Handle connection status
    this.signaling.onConnectionStatus((status: string, isConnected: boolean) => {
      this.onConnectionStatusCallback?.(status, isConnected);
    });
  }

  async connect(): Promise<void> {
    try {
      await this.signaling.connect();
    } catch (error) {
      console.error('Failed to connect:', error);
      throw error;
    }
  }

  private async handleSignalMessage(message: SignalMessage): Promise<void> {
    switch (message.type) {
      case 'offer':
        if (message.from && message.payload) {
          await this.handleOffer(message.from, message.payload);
        }
        break;
        
      case 'answer':
        if (message.from && message.payload) {
          await this.handleAnswer(message.from, message.payload);
        }
        break;
        
      case 'ice-candidate':
        if (message.from && message.payload) {
          await this.handleIceCandidate(message.from, message.payload);
        }
        break;
    }
  }

  private waitForDataChannel(targetPeerId: string): Promise<RTCDataChannel> {
    return new Promise<RTCDataChannel>((res, rej) => {
      let resolved = false; // Track if we've already resolved/rejected
      
      const checkChannel = () => {
        if (resolved) return; // Don't check if already resolved
        
        const dataChannel = this.dataChannels.get(targetPeerId);
        const pc = this.connections.get(targetPeerId);
        
        console.log(`Checking connection - DC state: ${dataChannel?.readyState || 'none'}, PC state: ${pc?.connectionState || 'none'}, ICE state: ${pc?.iceConnectionState || 'none'}`);
        
        if (dataChannel && dataChannel.readyState === 'open') {
          console.log(`✅ Data channel ready for ${targetPeerId}`);
          resolved = true;
          clearTimeout(timeoutId);
          res(dataChannel);
        } else if (pc && (pc.connectionState === 'failed' || pc.connectionState === 'closed')) {
          resolved = true;
          clearTimeout(timeoutId);
          rej(new Error('Connection failed. Please try again.'));
        } else {
          setTimeout(checkChannel, 500);
        }
      };
      
      // Create timeout BEFORE starting checks to avoid race condition
      const timeoutId = setTimeout(() => {
        if (resolved) return; // Don't timeout if already resolved
        resolved = true;
        const pc = this.connections.get(targetPeerId);
        const dc = this.dataChannels.get(targetPeerId);
        console.error(`Connection timeout - PC: ${pc?.connectionState}, ICE: ${pc?.iceConnectionState}, DC: ${dc?.readyState}`);
        rej(new Error('Connection timeout. Make sure both devices are on the same network.'));
      }, 30000);
      
      checkChannel();
    });
  }

  async sendFile(targetPeerId: string, file: File, skipRequest: boolean = false): Promise<void> {
    return new Promise(async (resolve, reject) => {
      this.cancelCurrentSend = false;
      this.currentSendPeerId = targetPeerId;
      
      try {
        console.log(`Starting file transfer to ${targetPeerId}: ${file.name} (${file.size} bytes)`);
        const pc = await this.getOrCreateConnection(targetPeerId);
        
        // Wait for data channel to be ready with improved timeout handling
        const dataChannel = await this.waitForDataChannel(targetPeerId);

        // Send file request first and wait for acceptance (skip if part of batch)
        if (!skipRequest) {
          console.log(`📤 Sending file-request for ${file.name}`);
          const requestMetadata = {
            type: 'file-request',
            fileName: file.name,
            fileSize: file.size,
            fileType: file.type
          };
          dataChannel.send(JSON.stringify(requestMetadata));

          // Wait for acceptance with improved error handling
          await new Promise<void>((res, rej) => {
            let timeout: NodeJS.Timeout;
            const originalOnMessage = dataChannel.onmessage;
            
            dataChannel.onmessage = (event) => {
              if (typeof event.data === 'string') {
                try {
                  const message = JSON.parse(event.data);
                  if (message.type === 'transfer-accepted') {
                    console.log('✅ Transfer accepted by receiver');
                    clearTimeout(timeout);
                    dataChannel.onmessage = originalOnMessage;
                    res();
                  } else if (message.type === 'transfer-rejected') {
                    console.log('❌ Transfer rejected by receiver');
                    clearTimeout(timeout);
                    dataChannel.onmessage = originalOnMessage;
                    rej(new Error('Transfer rejected by recipient'));
                  }
                } catch (e) {
                  console.error('Failed to parse acceptance message:', e);
                }
              }
            };
            
            timeout = setTimeout(() => {
              const pc = this.connections.get(targetPeerId);
              const dc = this.dataChannels.get(targetPeerId);
              console.error(`❌ Transfer request timeout - DataChannel: ${dc?.readyState}, Connection: ${pc?.connectionState}, ICE: ${pc?.iceConnectionState}`);
              dataChannel.onmessage = originalOnMessage;
              rej(new Error('Transfer request timeout. The receiver may not be responding.'));
            }, 30000);
          });
        } else {
          console.log(`⏭️ Skipping file-request for ${file.name} (part of batch)`);
        }

        // Send file metadata
        const metadata = {
          type: 'file-start',
          fileName: file.name,
          fileSize: file.size,
          fileType: file.type
        };
        dataChannel.send(JSON.stringify(metadata));

        // Send file in chunks
        let offset = 0;
        const startTime = Date.now();
        
        const readChunk = () => {
          if (this.cancelCurrentSend) {
            console.log('Transfer cancelled by user');
            this.cancelCurrentSend = false;
            this.currentSendPeerId = null;
            reject(new Error('Transfer cancelled'));
            return;
          }
          
          if (offset >= file.size) {
            // Send completion marker
            dataChannel.send(JSON.stringify({ type: 'file-end' }));
            console.log('File transfer complete');
            this.currentSendPeerId = null;
            resolve();
            return;
          }
          
          const chunk = file.slice(offset, offset + CHUNK_SIZE);
          const reader = new FileReader();
          
          reader.onerror = () => {
            reject(new Error('Failed to read file'));
          };
          
          reader.onload = (e) => {
            if (e.target?.result) {
              try {
                dataChannel.send(e.target.result as ArrayBuffer);
                offset += CHUNK_SIZE;
                
                const elapsed = (Date.now() - startTime) / 1000;
                const speed = elapsed > 0 ? offset / elapsed : 0;
                
                this.onTransferProgressCallback?.({
                  fileName: file.name,
                  fileSize: file.size,
                  transferred: Math.min(offset, file.size),
                  speed
                });
                
                // Implement backpressure - wait for buffer to drain
                const MAX_BUFFERED = CHUNK_SIZE * 8; // 128KB buffer max
                if (dataChannel.bufferedAmount > MAX_BUFFERED) {
                  // Wait longer if buffer is too full
                  const checkBuffer = () => {
                    if (dataChannel.bufferedAmount < MAX_BUFFERED / 2) {
                      readChunk();
                    } else {
                      setTimeout(checkBuffer, 50);
                    }
                  };
                  setTimeout(checkBuffer, 50);
                } else {
                  // Small delay to prevent overwhelming the channel
                  setTimeout(readChunk, 1);
                }
              } catch (error) {
                reject(new Error('Failed to send data'));
              }
            }
          };
          
          reader.readAsArrayBuffer(chunk);
        };
        
        readChunk();
      } catch (error) {
        reject(error);
      }
    });
  }

  async sendFiles(targetPeerId: string, files: File[]): Promise<void> {
    if (files.length === 0) {
      throw new Error('No files to send');
    }

    console.log(`Starting batch file transfer to ${targetPeerId}: ${files.length} files`);
    
    const pc = await this.getOrCreateConnection(targetPeerId);
    
    // Wait for data channel to be ready before sending
    const dataChannel = await this.waitForDataChannel(targetPeerId);

    const fileMetadata = files.map(f => ({
      fileName: f.name,
      fileSize: f.size,
      fileType: f.type
    }));

    const batchRequest = {
      type: 'batch-file-request',
      files: fileMetadata
    };
    dataChannel.send(JSON.stringify(batchRequest));

    await new Promise<void>((resolve, reject) => {
      let timeout: NodeJS.Timeout;
      const originalOnMessage = dataChannel.onmessage;
      
      dataChannel.onmessage = (event) => {
        if (typeof event.data === 'string') {
          try {
            const message = JSON.parse(event.data);
            if (message.type === 'batch-transfer-accepted') {
              console.log('✅ Batch transfer accepted by receiver');
              clearTimeout(timeout);
              dataChannel.onmessage = originalOnMessage;
              resolve();
            } else if (message.type === 'batch-transfer-rejected') {
              console.log('❌ Batch transfer rejected by receiver');
              clearTimeout(timeout);
              dataChannel.onmessage = originalOnMessage;
              reject(new Error('Batch transfer rejected by recipient'));
            }
          } catch (e) {
            console.error('Failed to parse batch acceptance message:', e);
          }
        }
      };
      
      timeout = setTimeout(() => {
        console.error('❌ Batch transfer request timeout');
        dataChannel.onmessage = originalOnMessage;
        reject(new Error('Batch transfer request timeout'));
      }, 30000);
    });

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      console.log(`Sending file ${i + 1}/${files.length}: ${file.name}`);
      // Skip individual file request since batch was already accepted
      await this.sendFile(targetPeerId, file, true);
      
      if (i < files.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    }
  }

  private async getOrCreateConnection(peerId: string): Promise<RTCPeerConnection> {
    if (this.connections.has(peerId)) {
      console.log(`Reusing existing connection to ${peerId}`);
      return this.connections.get(peerId)!;
    }

    console.log(`Creating new WebRTC connection to ${peerId}`);
    const pc = new RTCPeerConnection({ 
      iceServers: ICE_SERVERS,
      iceTransportPolicy: 'all'
    });
    this.connections.set(peerId, pc);

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.signaling.sendSignal({
          type: 'ice-candidate',
          from: this.peerId,
          to: peerId,
          payload: event.candidate.toJSON()
        }).catch(err => console.error('Failed to send ICE candidate:', err));
      }
    };

    pc.onconnectionstatechange = () => {
      console.log(`Connection state with ${peerId}:`, pc.connectionState);
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        this.connections.delete(peerId);
        this.dataChannels.delete(peerId);
      }
    };

    pc.oniceconnectionstatechange = () => {
      console.log(`ICE connection state with ${peerId}:`, pc.iceConnectionState);
    };

    // Create data channel with better configuration
    const dataChannel = pc.createDataChannel('fileTransfer', {
      ordered: true,
      maxRetransmits: 30
    });
    
    console.log(`Data channel created for ${peerId}, initial state: ${dataChannel.readyState}`);
    this.setupDataChannel(dataChannel, peerId);
    this.dataChannels.set(peerId, dataChannel);

    // Create and send offer
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    
    this.signaling.sendSignal({
      type: 'offer',
      from: this.peerId,
      to: peerId,
      payload: offer
    });

    return pc;
  }

  private async handleOffer(fromPeerId: string, offer: RTCSessionDescriptionInit): Promise<void> {
    const pc = new RTCPeerConnection({ 
      iceServers: ICE_SERVERS,
      iceTransportPolicy: 'all'
    });
    this.connections.set(fromPeerId, pc);

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.signaling.sendSignal({
          type: 'ice-candidate',
          from: this.peerId,
          to: fromPeerId,
          payload: event.candidate.toJSON()
        }).catch(err => console.error('Failed to send ICE candidate:', err));
      }
    };

    pc.onconnectionstatechange = () => {
      console.log(`Connection state with ${fromPeerId}:`, pc.connectionState);
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        this.connections.delete(fromPeerId);
        this.dataChannels.delete(fromPeerId);
      }
    };

    pc.oniceconnectionstatechange = () => {
      console.log(`ICE connection state with ${fromPeerId}:`, pc.iceConnectionState);
    };

    pc.ondatachannel = (event) => {
      const dataChannel = event.channel;
      this.setupDataChannel(dataChannel, fromPeerId);
      this.dataChannels.set(fromPeerId, dataChannel);
    };

    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);

    this.signaling.sendSignal({
      type: 'answer',
      from: this.peerId,
      to: fromPeerId,
      payload: answer
    });
  }

  private async handleAnswer(fromPeerId: string, answer: RTCSessionDescriptionInit): Promise<void> {
    const pc = this.connections.get(fromPeerId);
    if (pc) {
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
    }
  }

  private async handleIceCandidate(fromPeerId: string, candidate: RTCIceCandidateInit): Promise<void> {
    const pc = this.connections.get(fromPeerId);
    if (pc) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    }
  }

  private setupDataChannel(dataChannel: RTCDataChannel, peerId: string): void {
    dataChannel.binaryType = 'arraybuffer';
    
    dataChannel.onopen = () => {
      console.log(`✅ Data channel opened with ${peerId}`);
    };
    
    dataChannel.onclose = () => {
      console.log(`Data channel closed with ${peerId}`);
    };
    
    dataChannel.onerror = (error) => {
      console.error(`Data channel error with ${peerId}:`, error);
    };
    
    dataChannel.onmessage = (event) => {
      if (typeof event.data === 'string') {
        try {
          const message = JSON.parse(event.data);
          
          if (message.type === 'batch-file-request') {
            const peerName = this.peers.get(peerId)?.name || 'Unknown Device';
            
            this.pendingTransfer = {
              files: message.files,
              fromPeerId: peerId,
              accepted: false,
              receivedCount: 0,
            };

            this.onIncomingTransferCallback?.(
              peerName,
              message.files,
              () => {
                if (this.pendingTransfer) {
                  this.pendingTransfer.accepted = true;
                  const channel = this.dataChannels.get(peerId);
                  channel?.send(JSON.stringify({ type: 'batch-transfer-accepted' }));
                }
              },
              () => {
                this.pendingTransfer = null;
                const channel = this.dataChannels.get(peerId);
                channel?.send(JSON.stringify({ type: 'batch-transfer-rejected' }));
              }
            );
          } else if (message.type === 'file-request') {
            const peerName = this.peers.get(peerId)?.name || 'Unknown Device';
            
            this.pendingTransfer = {
              files: [{fileName: message.fileName, fileSize: message.fileSize}],
              fromPeerId: peerId,
              accepted: false,
              receivedCount: 0,
            };

            this.onIncomingTransferCallback?.(
              peerName,
              [{fileName: message.fileName, fileSize: message.fileSize}],
              () => {
                if (this.pendingTransfer) {
                  this.pendingTransfer.accepted = true;
                  const channel = this.dataChannels.get(peerId);
                  channel?.send(JSON.stringify({ type: 'transfer-accepted' }));
                }
              },
              () => {
                this.pendingTransfer = null;
                const channel = this.dataChannels.get(peerId);
                channel?.send(JSON.stringify({ type: 'transfer-rejected' }));
              }
            );
          } else if (message.type === 'transfer-accepted') {
            console.log('Transfer accepted by receiver');
          } else if (message.type === 'transfer-rejected') {
            console.log('Transfer rejected by receiver');
            this.onTransferProgressCallback?.({
              fileName: '',
              fileSize: 0,
              transferred: 0,
              speed: 0
            });
          } else if (message.type === 'transfer-cancelled') {
            console.log('Transfer cancelled by remote peer');
            this.cancelCurrentSend = true;
            this.receivingFile = null;
            this.pendingTransfer = null;
            this.onTransferProgressCallback?.({
              fileName: '',
              fileSize: 0,
              transferred: 0,
              speed: 0
            });
          } else if (message.type === 'file-start') {
            console.log(`📥 Received file-start for ${message.fileName}, pendingTransfer:`, this.pendingTransfer ? `accepted=${this.pendingTransfer.accepted}, files=${this.pendingTransfer.files.length}, receivedCount=${this.pendingTransfer.receivedCount}` : 'null');
            if (this.pendingTransfer && this.pendingTransfer.accepted) {
              this.receivingFile = {
                chunks: [],
                fileName: message.fileName,
                fileSize: message.fileSize,
                received: 0,
                startTime: Date.now()
              };
              
              this.onTransferProgressCallback?.({
                fileName: message.fileName,
                fileSize: message.fileSize,
                transferred: 0,
                speed: 0
              });
            }
          } else if (message.type === 'file-end') {
            if (this.receivingFile) {
              const blob = new Blob(this.receivingFile.chunks);
              this.onFileReceivedCallback?.(blob, this.receivingFile.fileName);
              this.receivingFile = null;
              
              // Increment received count and only clear pendingTransfer when all files are done
              if (this.pendingTransfer) {
                this.pendingTransfer.receivedCount++;
                console.log(`✅ File received: ${this.pendingTransfer.receivedCount}/${this.pendingTransfer.files.length}`);
                if (this.pendingTransfer.receivedCount >= this.pendingTransfer.files.length) {
                  console.log('✅ All files in batch received - clearing pendingTransfer');
                  this.pendingTransfer = null;
                }
              }
            }
          }
        } catch (e) {
          console.error('Failed to parse data channel message:', e);
        }
      } else if (event.data instanceof ArrayBuffer) {
        if (this.receivingFile) {
          this.receivingFile.chunks.push(event.data);
          this.receivingFile.received += event.data.byteLength;
          
          // Calculate receiver speed
          const elapsed = (Date.now() - this.receivingFile.startTime) / 1000;
          const speed = elapsed > 0 ? this.receivingFile.received / elapsed : 0;
          
          this.onTransferProgressCallback?.({
            fileName: this.receivingFile.fileName,
            fileSize: this.receivingFile.fileSize,
            transferred: this.receivingFile.received,
            speed
          });
        }
      }
    };
    
  }

  requestPeers(): void {
    // With Firestore, peers are automatically updated via onSnapshot
    // No need to explicitly request
  }

  updatePeerName(newName: string): void {
    this.peerName = newName;
    this.signaling.updatePeerName(newName);
  }

  onPeersUpdate(callback: (peers: Peer[]) => void): void {
    this.onPeersUpdateCallback = callback;
  }

  onConnectionStatus(callback: (status: string, isConnected: boolean) => void): void {
    this.onConnectionStatusCallback = callback;
  }

  onTransferProgress(callback: (progress: TransferProgress) => void): void {
    this.onTransferProgressCallback = callback;
  }

  onFileReceived(callback: (file: Blob, fileName: string) => void): void {
    this.onFileReceivedCallback = callback;
  }

  onIncomingTransfer(callback: (fromPeer: string, files: Array<{fileName: string, fileSize: number}>, accept: () => void, reject: () => void) => void): void {
    this.onIncomingTransferCallback = callback;
  }

  cancelTransfer(): void {
    const wasReceiving = this.receivingFile !== null || this.pendingTransfer !== null;
    const receivePeerId = this.pendingTransfer?.fromPeerId;
    const sendPeerId = this.currentSendPeerId;
    
    this.receivingFile = null;
    this.pendingTransfer = null;
    this.cancelCurrentSend = true;
    
    if (wasReceiving && receivePeerId) {
      const dataChannel = this.dataChannels.get(receivePeerId);
      if (dataChannel && dataChannel.readyState === 'open') {
        try {
          dataChannel.send(JSON.stringify({ type: 'transfer-cancelled' }));
        } catch (e) {
          console.error('Failed to send cancel message to receiver:', e);
        }
      }
    } else if (sendPeerId) {
      const dataChannel = this.dataChannels.get(sendPeerId);
      if (dataChannel && dataChannel.readyState === 'open') {
        try {
          dataChannel.send(JSON.stringify({ type: 'transfer-cancelled' }));
        } catch (e) {
          console.error('Failed to send cancel message to sender:', e);
        }
      }
    }
    
    this.onTransferProgressCallback?.({
      fileName: '',
      fileSize: 0,
      transferred: 0,
      speed: 0
    });
  }

  disconnect(): void {
    this.connections.forEach(pc => pc.close());
    this.connections.clear();
    this.dataChannels.clear();
    this.signaling.disconnect();
  }
}
