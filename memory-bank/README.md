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

## Quick Commands
- Edit a file: `editor -path <file> -new_text "<text>"`
- Add a new file: `editor -path <file> -insert_line <n> -new_text "<text>"` (omit `old_text` to create)
- Verify layout: `cd memory-bank && ls -la`

---

*Update this file whenever the project evolves.*