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
                    inst._obs_lock = Lock()
                    cls._instance = inst
        return cls._instance

    @classmethod
    def get_instance(cls) -> InMemoryEventBus:
        return cls()

    def subscribe(self, observer: NotificationObserver) -> None:
        with self._obs_lock:
            if observer not in self._observers:
                self._observers.append(observer)

    def clear_subscribers(self) -> None:
        with self._obs_lock:
            self._observers.clear()

    def publish(self, event: Any) -> None:
        with self._obs_lock:
            observers = list(self._observers)
        for observer in observers:
            observer.on_event(event)
