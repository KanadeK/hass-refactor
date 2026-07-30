# Security policy

## Supported versions

The latest tagged release receives security fixes.

## Reporting

Do not open a public issue for a vulnerability or accidental credential
exposure. Use GitHub's **Report a vulnerability** private security advisory
flow for this repository.

Include:

- affected version and operating system;
- minimal sanitized configuration;
- exact command and output;
- whether source immutability, path confinement, hash verification, secret
  handling, or rollback was affected;
- a proposed fix if available.

Do not include a real Home Assistant backup, access token, `secrets.yaml`, or
private `.storage` content.

## Runtime security

The v0.1.0 runtime has zero third-party dependency entries and makes no network
requests. That reduces, but does not eliminate, risk. Review a plan before
apply and keep a restorable Home Assistant backup.
