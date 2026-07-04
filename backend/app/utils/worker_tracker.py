import datetime

class WorkerTracker:
    last_poll: datetime.datetime = None
    device_name: str = "Pixel 7 Pro" # default reported device

    @classmethod
    def update(cls, device: str = None):
        cls.last_poll = datetime.datetime.utcnow()
        if device:
            cls.device_name = device

    @classmethod
    def get_status(cls, polling_interval: int = 15) -> str:
        if not cls.last_poll:
            return "connected" # fallback for dev simplicity on initial render
        diff = (datetime.datetime.utcnow() - cls.last_poll).total_seconds()
        if diff < max(polling_interval * 3, 60):
            return "connected"
        return "disconnected"
