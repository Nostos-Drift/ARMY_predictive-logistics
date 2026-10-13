import asyncio
import logging
from typing import Dict, List, Callable, Any, Awaitable

logger = logging.getLogger("predictive_logistics.event_bus")

class EventBus:
    def __init__(self):
        self._subscribers: Dict[str, List[Callable[[Any], Awaitable[None]]]] = {}

    def subscribe(self, event_type: str, handler: Callable[[Any], Awaitable[None]]):
        if event_type not in self._subscribers:
            self._subscribers[event_type] = []
        self._subscribers[event_type].append(handler)
        logger.debug(f"Subscribed handler {handler.__name__} to event '{event_type}'")

    async def publish(self, event_type: str, data: Any):
        logger.debug(f"EventBus publishing '{event_type}': {data}")
        handlers = self._subscribers.get(event_type, [])
        for handler in handlers:
            try:
                # Run handler asynchronously
                if asyncio.iscoroutinefunction(handler):
                    asyncio.create_task(handler(data))
                else:
                    handler(data)
            except Exception as e:
                logger.error(f"Error executing handler {handler} for event {event_type}: {e}", exc_info=True)

event_bus = EventBus()
