// WebRTC configuration with STUN and TURN servers
const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
];

// Allow configurable signaling server URL
const getSignalingUrl = (): string => {
  // Check if custom signaling server URL is set in environment
  const customUrl = process.env.NEXT_PUBLIC_SIGNALING_URL;
  if (customUrl) {
    return customUrl;
  }
  
  // Default to same-origin signaling server
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/signaling`;
};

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

type SignalMessage = {
  type: 'offer' | 'answer' | 'ice-candidate' | 'register' | 'peer-list' | 'request-peers';
  from?: string;
  to?: string;
  payload?: any;
  peerId?: string;
  peerName?: string;
  peers?: Peer[];
};

export class WebRTCManager {
  private ws: WebSocket | null = null;
  private peerId: string;
  private peerName: string;
  private peers: Map<string, Peer> = new Map();
  private connections: Map<string, RTCPeerConnection> = new Map();
  private dataChannels: Map<string, RTCDataChannel> = new Map();
  
  private onPeersUpdateCallback?: (peers: Peer[]) => void;
  private onConnectionStatusCallback?: (status: string, isConnected: boolean) => void;
  private onTransferProgressCallback?: (progress: TransferProgress) => void;
  private onFileReceivedCallback?: (file: Blob, fileName: string) => void;
  private onIncomingTransferCallback?: (fromPeer: string, fileName: string, fileSize: number, accept: () => void, reject: () => void) => void;
  
  // File transfer state
  private receivingFile: {
    chunks: ArrayBuffer[];
    fileName: string;
    fileSize: number;
    received: number;
  } | null = null;

  constructor(peerName: string) {
    this.peerId = this.generatePeerId();
    this.peerName = peerName;
  }

  private generatePeerId(): string {
    return `peer-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const wsUrl = getSignalingUrl();
      
      try {
        this.ws = new WebSocket(wsUrl);
      } catch (error) {
        console.error('Failed to create WebSocket:', error);
        this.onConnectionStatusCallback?.('Failed to connect', false);
        reject(error);
        return;
      }
      
      this.ws.onopen = () => {
        console.log('WebSocket connected');
        this.register();
        this.onConnectionStatusCallback?.('Connected • Ready to share', true);
        resolve();
      };
      
      this.ws.onmessage = (event) => {
        try {
          const message: SignalMessage = JSON.parse(event.data);
          this.handleSignalMessage(message);
        } catch (error) {
          console.error('Failed to parse message:', error);
        }
      };
      
      this.ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        this.onConnectionStatusCallback?.('Connection error', false);
      };
      
      this.ws.onclose = () => {
        console.log('WebSocket disconnected');
        this.onConnectionStatusCallback?.('Disconnected • Reconnecting...', false);
        
        // Attempt to reconnect after 3 seconds
        setTimeout(() => {
          if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
            this.connect().catch(e => console.error('Reconnection failed:', e));
          }
        }, 3000);
      };
    });
  }

  private register() {
    this.sendSignal({
      type: 'register',
      peerId: this.peerId,
      peerName: this.peerName,
    });
  }

  private sendSignal(message: SignalMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  private async handleSignalMessage(message: SignalMessage) {
    switch (message.type) {
      case 'peer-list':
        if (message.peers) {
          this.peers.clear();
          message.peers.forEach(peer => {
            if (peer.id !== this.peerId) {
              this.peers.set(peer.id, peer);
            }
          });
          this.onPeersUpdateCallback?.(Array.from(this.peers.values()));
        }
        break;
        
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

  async sendFile(targetPeerId: string, file: File): Promise<void> {
    return new Promise(async (resolve, reject) => {
      try {
        const pc = await this.getOrCreateConnection(targetPeerId);
        
        // Wait for data channel to be ready
        const waitForChannel = () => {
          return new Promise<RTCDataChannel>((res, rej) => {
            const checkChannel = () => {
              const dataChannel = this.dataChannels.get(targetPeerId);
              if (dataChannel && dataChannel.readyState === 'open') {
                res(dataChannel);
              } else {
                setTimeout(checkChannel, 100);
              }
            };
            checkChannel();
            
            // Timeout after 10 seconds
            setTimeout(() => rej(new Error('Data channel connection timeout')), 10000);
          });
        };
        
        const dataChannel = await waitForChannel();

        // Send file metadata first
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
          if (offset >= file.size) {
            // Send completion marker
            dataChannel.send(JSON.stringify({ type: 'file-end' }));
            console.log('File transfer complete');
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

  private async getOrCreateConnection(peerId: string): Promise<RTCPeerConnection> {
    if (this.connections.has(peerId)) {
      return this.connections.get(peerId)!;
    }

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.connections.set(peerId, pc);

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.sendSignal({
          type: 'ice-candidate',
          from: this.peerId,
          to: peerId,
          payload: event.candidate
        });
      }
    };

    pc.onconnectionstatechange = () => {
      console.log(`Connection state with ${peerId}:`, pc.connectionState);
    };

    // Create data channel
    const dataChannel = pc.createDataChannel('fileTransfer', {
      ordered: true,
    });
    
    this.setupDataChannel(dataChannel, peerId);
    this.dataChannels.set(peerId, dataChannel);

    // Create and send offer
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    
    this.sendSignal({
      type: 'offer',
      from: this.peerId,
      to: peerId,
      payload: offer
    });

    return pc;
  }

  private async handleOffer(fromPeerId: string, offer: RTCSessionDescriptionInit) {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.connections.set(fromPeerId, pc);

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.sendSignal({
          type: 'ice-candidate',
          from: this.peerId,
          to: fromPeerId,
          payload: event.candidate
        });
      }
    };

    pc.ondatachannel = (event) => {
      const dataChannel = event.channel;
      this.setupDataChannel(dataChannel, fromPeerId);
      this.dataChannels.set(fromPeerId, dataChannel);
    };

    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);

    this.sendSignal({
      type: 'answer',
      from: this.peerId,
      to: fromPeerId,
      payload: answer
    });
  }

  private async handleAnswer(fromPeerId: string, answer: RTCSessionDescriptionInit) {
    const pc = this.connections.get(fromPeerId);
    if (pc) {
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
    }
  }

  private async handleIceCandidate(fromPeerId: string, candidate: RTCIceCandidateInit) {
    const pc = this.connections.get(fromPeerId);
    if (pc) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    }
  }

  private setupDataChannel(dataChannel: RTCDataChannel, peerId: string) {
    dataChannel.binaryType = 'arraybuffer';
    
    dataChannel.onopen = () => {
      console.log(`Data channel opened with ${peerId}`);
    };
    
    dataChannel.onmessage = (event) => {
      if (typeof event.data === 'string') {
        try {
          const message = JSON.parse(event.data);
          
          if (message.type === 'file-start') {
            this.receivingFile = {
              chunks: [],
              fileName: message.fileName,
              fileSize: message.fileSize,
              received: 0
            };
          } else if (message.type === 'file-end') {
            if (this.receivingFile) {
              const blob = new Blob(this.receivingFile.chunks);
              this.onFileReceivedCallback?.(blob, this.receivingFile.fileName);
              this.receivingFile = null;
            }
          }
        } catch (e) {
          console.error('Failed to parse data channel message:', e);
        }
      } else if (event.data instanceof ArrayBuffer) {
        if (this.receivingFile) {
          this.receivingFile.chunks.push(event.data);
          this.receivingFile.received += event.data.byteLength;
          
          this.onTransferProgressCallback?.({
            fileName: this.receivingFile.fileName,
            fileSize: this.receivingFile.fileSize,
            transferred: this.receivingFile.received,
            speed: 0 // Calculate if needed
          });
        }
      }
    };
    
    dataChannel.onerror = (error) => {
      console.error('Data channel error:', error);
    };
    
    dataChannel.onclose = () => {
      console.log(`Data channel closed with ${peerId}`);
    };
  }

  requestPeers() {
    this.sendSignal({ type: 'request-peers' });
  }

  updatePeerName(newName: string) {
    this.peerName = newName;
    this.register();
  }

  onPeersUpdate(callback: (peers: Peer[]) => void) {
    this.onPeersUpdateCallback = callback;
  }

  onConnectionStatus(callback: (status: string, isConnected: boolean) => void) {
    this.onConnectionStatusCallback = callback;
  }

  onTransferProgress(callback: (progress: TransferProgress) => void) {
    this.onTransferProgressCallback = callback;
  }

  onFileReceived(callback: (file: Blob, fileName: string) => void) {
    this.onFileReceivedCallback = callback;
  }

  disconnect() {
    this.connections.forEach(pc => pc.close());
    this.connections.clear();
    this.dataChannels.clear();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
