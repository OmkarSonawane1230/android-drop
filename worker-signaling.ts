/**
 * Cloudflare Worker Signaling Server for WebRTC AirDrop
 * 
 * This is a production-ready signaling server that can be deployed to Cloudflare Workers.
 * It uses Durable Objects to maintain WebSocket connections and peer state.
 * 
 * To deploy:
 * 1. Install Wrangler: npm install -g wrangler
 * 2. Create wrangler.toml configuration
 * 3. Deploy: wrangler deploy
 * 
 * Configuration in wrangler.toml:
 * 
 * name = "airdrop-signaling"
 * main = "cloudflare-worker-signaling.js"
 * compatibility_date = "2024-01-01"
 * 
 * [[durable_objects.bindings]]
 * name = "SIGNALING"
 * class_name = "SignalingServer"
 * 
 * [[migrations]]
 * tag = "v1"
 * new_classes = ["SignalingServer"]
 */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    
    // Handle WebSocket upgrade for signaling path
    if (url.pathname === '/signaling' && request.headers.get('Upgrade') === 'websocket') {
      // Get or create the Durable Object instance
      const id = env.SIGNALING.idFromName('global-signaling');
      const obj = env.SIGNALING.get(id);
      return obj.fetch(request);
    }
    
    // Health check endpoint
    if (url.pathname === '/health') {
      return new Response('OK', { status: 200 });
    }
    
    return new Response('Not found', { status: 404 });
  }
};

export class SignalingServer {
  constructor(state, env) {
    this.state = state;
    this.peers = new Map();
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket', { status: 400 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    await this.handleSession(server);

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  async handleSession(websocket) {
    websocket.accept();

    let currentPeerId = null;

    const broadcastPeerList = () => {
      const peerList = Array.from(this.peers.values()).map(p => ({
        id: p.id,
        name: p.name,
        isOnline: true
      }));

      const message = JSON.stringify({
        type: 'peer-list',
        peers: peerList
      });

      this.peers.forEach(peer => {
        try {
          peer.ws.send(message);
        } catch (error) {
          console.error('Failed to send to peer:', error);
        }
      });
    };

    websocket.addEventListener('message', (event) => {
      try {
        const message = JSON.parse(event.data);

        switch (message.type) {
          case 'register':
            if (message.peerId && message.peerName) {
              currentPeerId = message.peerId;
              this.peers.set(message.peerId, {
                id: message.peerId,
                name: message.peerName,
                ws: websocket
              });
              console.log(`Peer registered: ${message.peerName} (${message.peerId})`);
              broadcastPeerList();
            }
            break;

          case 'request-peers':
            broadcastPeerList();
            break;

          case 'offer':
          case 'answer':
          case 'ice-candidate':
            if (message.to && message.from) {
              const targetPeer = this.peers.get(message.to);
              if (targetPeer) {
                try {
                  targetPeer.ws.send(JSON.stringify(message));
                } catch (error) {
                  console.error('Failed to forward message:', error);
                }
              }
            }
            break;
        }
      } catch (error) {
        console.error('WebSocket message error:', error);
      }
    });

    websocket.addEventListener('close', () => {
      if (currentPeerId) {
        console.log(`Peer disconnected: ${currentPeerId}`);
        this.peers.delete(currentPeerId);
        broadcastPeerList();
      }
    });

    websocket.addEventListener('error', (error) => {
      console.error('WebSocket error:', error);
    });
  }
}
