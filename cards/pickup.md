# Fieldstone local · Boarding restriction

Can a rider board the Fieldstone local? The outgoing row is drop-off only. Check pickup_type on departure and drop_off_type on arrival separately. A stop in the timetable does not imply permission to board.

```json
{
  "zone": "America/New_York",
  "arrival": {
    "date": "20260617",
    "time": "21:02:00",
    "base": true,
    "exception": 0,
    "access": 0
  },
  "departure": {
    "date": "20260617",
    "time": "21:24:00",
    "base": true,
    "exception": 0,
    "access": 1
  },
  "minimum": 600
}
```
