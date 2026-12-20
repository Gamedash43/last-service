# Quay transfer · First departure

Can the 01:55 arrival connect to the 01:10 departure at Quay? Both trips belong to Saturday service. The outbound train runs during the first occurrence of 01:10. Keep the date and offset when comparing instants. A match on station and wall time alone also retrieves a later train that displays the same time.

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
    "date": "20261031",
    "time": "25:10:00",
    "base": true,
    "exception": 0,
    "access": 0
  },
  "minimum": 600
}
```
