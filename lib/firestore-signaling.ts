import {
  collection,
  doc,
  setDoc,
  onSnapshot,
  updateDoc,
  serverTimestamp,
  query,
  where,
  deleteDoc,
  Timestamp,
  getDocs,
} from 'firebase/firestore';
import { db } from './firebase';

export interface Peer {
  id: string;
  name: string;
  isOnline: boolean;
}

export type SignalMessage = {
  type: 'offer' | 'answer' | 'ice-candidate';
  from: string;
  to: string;
  payload: any;
  timestamp?: any;
};

export class FirestoreSignaling {
  private peerId: string;
  private peerName: string;
  private unsubscribeSignals?: () => void;
  private unsubscribePeers?: () => void;
  private presenceInterval?: NodeJS.Timeout;
  private cleanupInterval?: NodeJS.Timeout;

  private onSignalCallback?: (message: SignalMessage) => void;
  private onPeersUpdateCallback?: (peers: Peer[]) => void;
  private onConnectionStatusCallback?: (status: string, isConnected: boolean) => void;

  constructor(peerId: string, peerName: string) {
    this.peerId = peerId;
    this.peerName = peerName;
  }

  async connect(): Promise<void> {
    try {
      // Register this peer in Firestore
      await this.registerPeer();

      // Listen for incoming signals
      this.listenForSignals();

      // Listen for peer updates
      this.listenForPeers();

      // Send presence heartbeat every 30 seconds
      this.startPresenceHeartbeat();

      // Start periodic cleanup to remove stale peer documents
      this.startPeriodicCleanup();

      this.onConnectionStatusCallback?.('Connected • Ready to share', true);
    } catch (error) {
      console.error('Failed to connect to Firestore:', error);
      this.onConnectionStatusCallback?.('Connection error', false);
      throw error;
    }
  }

  private async registerPeer(): Promise<void> {
    const peerRef = doc(db, 'peers', this.peerId);
    await setDoc(peerRef, {
      id: this.peerId,
      name: this.peerName,
      isOnline: true,
      lastSeen: serverTimestamp(),
    });
  }

  private async updatePresence(): Promise<void> {
    try {
      const peerRef = doc(db, 'peers', this.peerId);
      // Use setDoc with merge to handle cases where the document was deleted
      await setDoc(peerRef, {
        id: this.peerId,
        name: this.peerName,
        lastSeen: serverTimestamp(),
        isOnline: true,
      }, { merge: true });
    } catch (error) {
      console.error('Failed to update presence:', error);
    }
  }

  private startPresenceHeartbeat(): void {
    // Update presence every 30 seconds to reduce writes
    // This is sufficient since we check for offline peers if not seen within 60 seconds
    this.presenceInterval = setInterval(() => {
      this.updatePresence();
    }, 30000);
  }

  private startPeriodicCleanup(): void {
    // Run cleanup every 2 minutes to remove stale peer documents
    // This keeps the database clean without excessive operations
    this.cleanupInterval = setInterval(() => {
      this.cleanupStalePeers();
    }, 120000); // 2 minutes
    
    // Run initial cleanup after 30 seconds
    setTimeout(() => {
      this.cleanupStalePeers();
    }, 30000);
  }

  private listenForSignals(): void {
    const signalsRef = collection(db, 'signals');
    const q = query(signalsRef, where('to', '==', this.peerId));

    this.unsubscribeSignals = onSnapshot(q, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const data = change.doc.data() as SignalMessage;
          
          // Only process signals meant for this peer
          if (data.to === this.peerId) {
            this.onSignalCallback?.(data);
            
            // Delete the signal after processing to keep the database clean
            deleteDoc(change.doc.ref).catch(console.error);
          }
        }
      });
    });
  }

  private listenForPeers(): void {
    const peersRef = collection(db, 'peers');
    let previousPeerState: string | null = null;

    this.unsubscribePeers = onSnapshot(peersRef, (snapshot) => {
      const now = Date.now();
      const peers: Peer[] = [];

      snapshot.docs.forEach((doc) => {
        const data = doc.data();
        
        // Skip self
        if (data.id === this.peerId) return;

        // Check if peer is online (last seen within 60 seconds)
        // Increased timeout to match the 30-second heartbeat interval
        const lastSeen = data.lastSeen?.toMillis?.() || 0;
        const isOnline = now - lastSeen < 60000;

        peers.push({
          id: data.id,
          name: data.name,
          isOnline,
        });
      });

      // Only trigger callback if peers actually changed (not just timestamps)
      const currentPeerState = JSON.stringify(
        peers.map(p => ({ id: p.id, name: p.name, isOnline: p.isOnline }))
      );
      
      if (currentPeerState !== previousPeerState) {
        previousPeerState = currentPeerState;
        this.onPeersUpdateCallback?.(peers);
      }
    });
  }

  async sendSignal(message: Omit<SignalMessage, 'timestamp'>): Promise<void> {
    try {
      const signalRef = doc(collection(db, 'signals'));
      await setDoc(signalRef, {
        ...message,
        timestamp: serverTimestamp(),
      });
    } catch (error) {
      console.error('Failed to send signal:', error);
      throw error;
    }
  }

  async updatePeerName(newName: string): Promise<void> {
    this.peerName = newName;
    const peerRef = doc(db, 'peers', this.peerId);
    await setDoc(peerRef, {
      name: newName,
      lastSeen: serverTimestamp(),
      isOnline: true,
    }, { merge: true });
  }

  // Cleanup methods kept for reference but not called on connect to reduce database reads
  // Signals are automatically cleaned up when processed (see listenForSignals)
  // Stale peers are filtered client-side based on lastSeen timestamp
  
  private async cleanupOldSignals(): Promise<void> {
    // Note: This method is no longer called on connect to reduce reads
    // Signals are automatically deleted after being processed in listenForSignals()
    try {
      const signalsRef = collection(db, 'signals');
      const snapshot = await getDocs(signalsRef);
      const now = Date.now();

      const deletePromises: Promise<void>[] = [];

      snapshot.docs.forEach((doc) => {
        const data = doc.data();
        const timestamp = data.timestamp as Timestamp;
        
        // Delete signals older than 1 minute
        if (timestamp && now - timestamp.toMillis() > 60000) {
          deletePromises.push(deleteDoc(doc.ref));
        }
      });

      await Promise.all(deletePromises);
    } catch (error) {
      console.error('Failed to cleanup old signals:', error);
    }
  }

  private async cleanupStalePeers(): Promise<void> {
    // Periodically delete stale peer documents to keep database clean
    try {
      const peersRef = collection(db, 'peers');
      const snapshot = await getDocs(peersRef);
      const now = Date.now();

      const deletePromises: Promise<void>[] = [];

      snapshot.docs.forEach((docSnapshot) => {
        const data = docSnapshot.data();
        
        // Skip our own peer document to avoid deleting ourselves
        if (data.id === this.peerId) {
          return;
        }
        
        const lastSeen = data.lastSeen?.toMillis?.() || 0;
        
        // Delete peers that haven't been seen in over 90 seconds
        // This is 3x the heartbeat interval to avoid race conditions
        if (now - lastSeen > 90000) {
          console.log(`Cleaning up stale peer: ${data.name} (${data.id})`);
          deletePromises.push(deleteDoc(docSnapshot.ref));
        }
      });

      if (deletePromises.length > 0) {
        await Promise.all(deletePromises);
        console.log(`Cleaned up ${deletePromises.length} stale peer(s)`);
      }
    } catch (error) {
      console.error('Failed to cleanup stale peers:', error);
    }
  }

  onSignal(callback: (message: SignalMessage) => void): void {
    this.onSignalCallback = callback;
  }

  onPeersUpdate(callback: (peers: Peer[]) => void): void {
    this.onPeersUpdateCallback = callback;
  }

  onConnectionStatus(callback: (status: string, isConnected: boolean) => void): void {
    this.onConnectionStatusCallback = callback;
  }

  async disconnect(): Promise<void> {
    // Clear intervals FIRST to stop any pending updates
    if (this.presenceInterval) {
      clearInterval(this.presenceInterval);
      this.presenceInterval = undefined;
    }
    
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = undefined;
    }

    // Unsubscribe from listeners
    this.unsubscribeSignals?.();
    this.unsubscribePeers?.();

    // Delete peer document instead of marking offline
    // This prevents the race condition with heartbeat updates
    try {
      const peerRef = doc(db, 'peers', this.peerId);
      await deleteDoc(peerRef);
    } catch (error) {
      // Ignore errors if document doesn't exist
      if (error instanceof Error && !error.message.includes('NOT_FOUND')) {
        console.error('Failed to delete peer document:', error);
      }
    }
  }
}
