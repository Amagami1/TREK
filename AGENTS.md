# TREK fork development

Before changing features, read [the status](docs/DEVELOPMENT_STATUS.md), [the roadmap](docs/PROJECT_ROADMAP.md),
and [the log](docs/DEVELOPMENT_LOG.md). For China-specific work, also read [the setup notes](docs/china-development.md).

- Use versioned feature branches and draft pull requests. Keep main suitable for syncing upstream.
- Prefer upstream implementations for overlapping features and its existing contracts for additions.
- Update the status and development log with each feature. Record verification that actually ran.
- Use WGS-84 internally and convert provider coordinates at the boundary. Preserve upstream licenses and keep all credentials, uploads, and local data out of Git.
