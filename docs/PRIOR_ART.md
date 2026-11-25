# Prior art and how Teletype differs

| Approach | Works with a real TTY | No human operator | Survives states dropping TTY relay | Family can just text back | Braille pacing |
|---|---|---|---|---|---|
| AI relay apps (for example Nagish) | No (smartphone app) | Yes | Yes | No | Partial |
| Traditional 711 TTY relay | Yes | No | No | No | On request |
| Captioned phones | No | Partial | n/a | No | No |
| **Teletype** | **Yes** | **Yes** | **Yes** | **Yes** | **Yes (automatic)** |

## Inspiration

**Faxi** (Kiroween 2025, Best Resurrection) bridged fax machines to the internet for offline seniors in Japan. Teletype shares the idea of keeping a trusted old device and bridging it with AI and strong safety rules. It differs in its users (deaf and deafblind people), its technical core (real-time Baudot FSK decoding and encoding over live voice calls) and its reason to exist now (the 2026 relay and copper retirements).

## Tools used in testing only

**minimodem** (GPL) is used as an independent oracle in tests. It is not imported, vendored or shipped.
