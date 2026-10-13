# Re-export from app.realtime.ws_manager for backward compatibility
from app.realtime.ws_manager import ws_manager, WebSocketManager

__all__ = ["ws_manager", "WebSocketManager"]
