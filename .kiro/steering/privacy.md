---
inclusion: always
---

# Privacy

- **No recordings.** Call audio is processed in memory and never written to disk or logs. Test fixtures are generated or recorded with consent and live only in `fixtures/audio/`.
- **Trusted contacts only.** The SMS bridge delivers only to and from contacts on the user's allowlist. Messages from unknown numbers are dropped and the sender gets a neutral reply.
- **Encrypt message content at rest** and expire it (default 7 days). Store only what delivery needs.
- **Metadata-only dashboard by default.** Content is visible only to the user it belongs to.
- **No phone numbers or message text in logs, errors, analytics or commits.** Mask numbers as `***-***-1234`.
- **Secrets** come from environment variables; `.env` is gitignored; `.env.example` lists names only.
- **Announce the relay.** Every relayed call starts with: "This is an automated text relay call for a deaf caller."
