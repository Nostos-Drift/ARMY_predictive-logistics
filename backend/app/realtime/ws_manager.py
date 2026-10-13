import json
import logging
from typing import Dict, List, Optional, Any
from fastapi import WebSocket, WebSocketDisconnect
from jose import jwt, JWTError
from app.core.config import settings

logger = logging.getLogger("predictive_logistics.websocket")

class ConnectionMeta:
    def __init__(self, websocket: WebSocket, username: str, role: str, location_id: Optional[str] = None):
        self.websocket = websocket
        self.username = username
        self.role = role
        self.location_id = location_id

class WebSocketManager:
    def __init__(self):
        self.active_connections: List[ConnectionMeta] = []

    async def connect(self, websocket: WebSocket, token: Optional[str] = None) -> Optional[ConnectionMeta]:
        await websocket.accept()
        username = "anonymous"
        role = "guest"
        location_id = None

        if token:
            try:
                payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
                username = payload.get("sub", "user")
                role = payload.get("role", "planner")
                location_id = payload.get("location_id")
            except JWTError:
                logger.warning("Invalid JWT on WebSocket connection")
                await websocket.close(code=1008, reason="Authentication failed")
                return None

        meta = ConnectionMeta(websocket, username, role, location_id)
        self.active_connections.append(meta)
        logger.info(f"WebSocket client connected: {username} ({role}, {location_id}). Total: {len(self.active_connections)}")
        return meta

    def disconnect(self, meta: ConnectionMeta):
        if meta in self.active_connections:
            self.active_connections.remove(meta)
            logger.info(f"WebSocket client disconnected: {meta.username}. Remaining: {len(self.active_connections)}")

    async def broadcast(self, message: Dict[str, Any]):
        dead_connections = []
        msg_str = json.dumps(message)
        event_location = message.get("data", {}).get("location_id")

        for meta in list(self.active_connections):
            # Role filtering:
            # Field Commander only receives events for their own location or global broadcasts
            if meta.role == "field_commander" and meta.location_id and event_location:
                if event_location != meta.location_id:
                    continue

            try:
                await meta.websocket.send_text(msg_str)
            except Exception as e:
                logger.debug(f"Failed to send to client {meta.username}: {e}")
                dead_connections.append(meta)

        for dead in dead_connections:
            self.disconnect(dead)

    async def send_heartbeat(self):
        """Pings all active WebSocket connections and cleans up dead sockets."""
        dead_connections = []
        ping_msg = json.dumps({"type": "HEARTBEAT", "timestamp": str(logging.time.time())})
        for meta in list(self.active_connections):
            try:
                await meta.websocket.send_text(ping_msg)
            except Exception:
                dead_connections.append(meta)

        for dead in dead_connections:
            self.disconnect(dead)

ws_manager = WebSocketManager()
