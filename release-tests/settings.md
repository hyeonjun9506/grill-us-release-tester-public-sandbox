# Release Tester Settings

## Environments

| Name | Base URL | Allowed Hosts | Run Kind On Deploy |
| :--- | :--- | :--- | :--- |
| dev | http://127.0.0.1:41731 | 127.0.0.1:41731 | deploy |

## Production Hosts

- prod.example.invalid

## Version Check

| Environment | Service | Method | Location | Timeout | Interval |
| :--- | :--- | :--- | :--- | :--- | :--- |
| dev | web | endpoint | /version | 2m | 10s |

## Production Release

- Tag Pattern: v*
- Production Branch: main

## Accounts

| Role | Secret Names | Human Steps | Login Bootstrap | Cwd | Browser Port |
| --- | --- | --- | --- | --- | --- |
| member | RT_MEMBER_USER, RT_MEMBER_PASSWORD | none | node fixture/bootstrap.cjs | . | 9223 |

## Data Policy

- Marker Prefix: rt
- Released:
- Extra Forbidden:

## Existing E2E

| Command | Cwd | Base URL Env |
| :--- | :--- | :--- |
| node fixture/e2e.cjs | . | RT_BASE_URL |

## Checks

| Check | deploy | release | full | Threshold |
| :--- | :--- | :--- | :--- | :--- |
| console | on | on | on | |
| network | on | on | on | |
| lighthouse-a11y | off | on | on | |
| performance | off | on | on | |

## Project Rules

## CI

- Host: claude
- Deploy Workflow: Deploy dev
- Schedule Full: off

### Branches

| Branch | Environment |
| --- | --- |
| dev | dev |

### Limits

| Run Kind | Max Turns | Timeout Minutes |
| --- | --- | --- |
| deploy | 50 | 20 |
| release | 100 | 40 |
| full | 150 | 60 |

## Case Storage

- Mode: pr
- Branch Prefix: release-tester/cases-

## Release Gate

- Status Context: release-tester/release/dev
- Override Workflow: release-tester-override.yml
