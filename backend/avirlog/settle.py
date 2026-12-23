from datetime import datetime, timedelta
from typing import List

RETAP = timedelta(seconds=60)


def settle(logs: List[dict]) -> List[dict]:
    """Taps within a minute of each other are one reading, and the last one counts.

    The minute runs from the first tap. `logs` is one day's rows, oldest first.
    Same rule as `settle` in frontend/src/lib/insightsStats.ts.
    """
    out: List[dict] = []
    first = None
    for log in logs:
        at = datetime.fromisoformat(log["created_at"])
        if first is not None and at - first < RETAP:
            out[-1] = log
        else:
            first = at
            out.append(log)
    return out
