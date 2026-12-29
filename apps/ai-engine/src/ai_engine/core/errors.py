class SpecialistError(Exception):
    """A plant specialist answered with an error; the message is safe to show and log."""


class DiagnosisError(Exception):
    """The diagnosis cannot be produced; code and message are safe to return to the caller."""

    def __init__(
        self, code: str, status: int, message: str, *, retry_after_s: float | None = None
    ) -> None:
        super().__init__(message)
        self.code = code
        self.status = status
        self.message = message
        # When a rate-limited provider says it will answer again
        self.retry_after_s = retry_after_s
