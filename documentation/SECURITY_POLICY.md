# SECURITY POLICY
- No secrets in repo; never push keys/tokens. Cloud/AI endpoints off by default; user can disable cloud processing.
- Never collect user audio/projects without explicit consent; local-first processing.
- Project files are data-only (no code execution); parsers must validate sizes (WAV reader checks chunk bounds).
- Before cloud launch: auth, TLS, privacy policy, threat model, penetration tests (Phase 6/7).
