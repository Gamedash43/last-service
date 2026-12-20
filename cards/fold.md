# Quay transfer · Second departure

Can the 01:55 arrival connect to the 01:10 departure at Quay? The arrival belongs to Saturday service. The outbound train uses Sunday service after the clocks turn back. Anchor each trip at noon on its own service date, subtract twelve elapsed hours, then add the printed service time. Preserve both UTC offsets in your answer. Without a trip identifier or service date, ask which departure the rider means.

```json
{
  "zone": "America/New_York",
  "arrival": {
    "date": "20261031",
    "time": "25:55:00",
    "base": true,
    "exception": 0,
    "access": 0
  },
  "departure": {
    "date": "20261101",
    "time": "01:10:00",
    "base": true,
    "exception": 0,
    "access": 0
  },
  "minimum": 600
}
```
