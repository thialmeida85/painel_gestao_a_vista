# Memory Bank – painelgestao

> Initialized 2026-12-14. This directory holds the canonical reference for the **painelgestao** trading‑TV dashboard.

## Purpose
A lightweight “memory bank” that records architecture decisions, conventions, and live updates so future sessions can pick them up without re‑reading source files.

## Structure
| File | What it contains |
|---|---|
| `projectbrief.md` | High‑level project goal & scope |
| `productContext.md` | Pages, routes, data flows, user roles |
| `activeContext.md` | Current runtime state (routers, procedures, sync loops) |
| `systemPatterns.md` | Shared patterns across layers (procedures, wouter, commercial sync) |
| `techContext.md` | Stack versions, tooling, build/test commands |
| `progress.md` | Changelog / status |

## Quick Commands (PowerShell, Windows)
- List this folder: `Get-ChildItem -LiteralPath 'C:\Dev\painel_comercial_tv\memory-bank'`
- Read a file: use the read tool on its absolute path (e.g. `C:\Dev\painel_comercial_tv\memory-bank\activeContext.md`)
- Update a file: edit the absolute path in place, then re-read the file to verify the change

## Maintenance rules
- Read all files in this folder at the start of a session before changing code.
- After a significant change: update `activeContext.md` (current state) and `progress.md` (what was done); update `systemPatterns.md` only when a reusable pattern changes.
- Keep entries factual — verify against source (`server/_core/index.ts`, `server/routers.ts`, `client/src/App.tsx`, `package.json`) instead of copying claims forward.

---

*Update this file whenever the project evolves.*