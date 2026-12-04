from __future__ import annotations

from threading import Lock
from typing import Any

from app.domain.ports.notifier_port import NotificationObserver


class InMemoryEventBus:
    """Thread-safe Singleton Observer subject dispatching domain events."""

    _instance: InMemoryEventBus | None = None
    _lock: Lock = Lock()

    def __new__(cls) -> InMemoryEventBus:
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    inst = super().__new__(cls)
                    inst._observers = []
                    cls._instance = inst
        return cls._instance

    @classmethod
    def get_instance(cls) -> InMemoryEventBus:
        return cls()

    def subscribe(self, observer: NotificationObserver) -> None:
        if observer not in self._observers:
            self._observers.append(observer)

    def clear_subscribers(self) -> None:
        self._observers.clear()

    def publish(self, event: Any) -> None:
        for observer in list(self._observers):
            observer.on_event(event)
