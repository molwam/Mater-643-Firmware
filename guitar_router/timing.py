"""
Central timing constants for the switching sequence.
Values are placeholders — tune on the real prototype.
"""

# After muting all amp signal/fx outputs, wait this long before touching routing relays.
MUTE_HOLD_MS: int = 50

# After routing relays have settled, wait before unmuting.
UNMUTE_DELAY_MS: int = 30

# Overlap period for make-before-break speaker switching:
# new speaker path is connected, then we wait this long before disconnecting old path.
MAKE_BEFORE_BREAK_OVERLAP_MS: int = 10

# Minimum time an amp should warm up after power-on before signal is routed through it.
# Set to 0 to disable (tubes may need 30-60 s; solid-state often 0).
AMP_WARMUP_MS: int = 0

# Polling interval for the daemon's main loop.
DAEMON_POLL_MS: int = 50
