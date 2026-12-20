"""Cross-check src/clock.mjs with Python 3.10+ and an installed IANA database."""

import json
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)

# Probe the previous, current and next service day around each transition.
DATES = {
    "America/New_York": ("20260308", "20261101"),
    "America/St_Johns": ("20260308", "20261101"),
    "Australia/Lord_Howe": ("20260405", "20261004"),  # 30-minute shifts
    "Atlantic/Azores": ("20260329", "20261025"),  # missing or repeated midnight
    "Pacific/Chatham": ("20260405", "20260927"),
    "Asia/Kathmandu": ("20240229",),
    "Pacific/Kiritimati": ("20261231",),
    "Pacific/Pago_Pago": ("20261231",),
    "UTC": ("20240229",),
}
TIMES = """
0:00:00 00:00:00 00:00:01 00:29:59 00:30:00 00:59:59 1:00:00 01:10:00
01:29:59 01:30:00 01:55:00 01:59:59 02:00:00 02:29:59 02:30:00
02:44:59 02:45:00 02:59:59 03:00:00 03:44:59 03:45:00 11:59:59 12:00:00
12:00:01 23:59:59 24:00:00 24:59:59 25:00:00 25:55:00 25:59:59 26:00:00
26:44:59 26:45:00 27:44:59 27:45:00 35:59:59 36:00:00 47:59:59
""".split()


def cases():
    for name, dates in DATES.items():
        zone = ZoneInfo(name)
        for date in dates:
            for delta in (-1, 0, 1):
                day = datetime.strptime(date, "%Y%m%d") + timedelta(days=delta)
                # GTFS Schedule, Field Types, Time. Do elapsed arithmetic in UTC
                # so subtracting 12 hours crosses an offset change correctly.
                noon = day.replace(hour=12, tzinfo=zone).astimezone(timezone.utc)
                start = noon - timedelta(hours=12)
                for time in TIMES:
                    h, m, s = map(int, time.split(":"))
                    stamp = start + timedelta(hours=h, minutes=m, seconds=s)
                    yield (day.strftime("%Y%m%d"), time, name), (stamp - EPOCH) // timedelta(milliseconds=1)


def main():
    inputs, expected = zip(*cases())
    script = """
        import { readFileSync } from 'node:fs';
        import { instant } from './src/clock.mjs';
        const inputs = JSON.parse(readFileSync(0, 'utf8'));
        console.log(JSON.stringify(inputs.map(args => instant(...args))));
    """
    result = subprocess.run(
        ["node", "--input-type=module", "-e", script], cwd=ROOT,
        input=json.dumps(inputs), text=True, stdout=subprocess.PIPE, check=True,
    )
    actual = json.loads(result.stdout)
    errors = [
        f"{args} expected {want} ms, got {got!r}"
        for args, want, got in zip(inputs, expected, actual, strict=True)
        if type(got) is not int or got != want
    ]
    if errors:
        raise SystemExit(f"{len(errors)} mismatches\n" + "\n".join(errors[:8]))
    print(f"Matched {len(inputs)} UTC instants in {len(DATES)} zones.")


if __name__ == "__main__":
    main()
