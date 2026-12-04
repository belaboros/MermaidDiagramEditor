# Project Context

## Project Identity

| Field | Value | Source |
|---|---|---|
| Project name | mermaid-diagram-editor | package.json::name |
| Repository/package | MermaidDiagramEditor | user decision |
| Project code/key | none | user decision |

## Work Item Tracker

| Field | Value |
|---|---|
| Provider | not configured |
| Key/prefix | none |

## Ticket Adapter

**Status**: not configured
**Adapter**: not configured
**Lookup**: not configured
**Create**: not configured
**Output**: not configured
**Comment**: not configured

## Source Control And Review

| Field | Value |
|---|---|
| Provider | GitHub |
| Repository remote | https://github.com/belaboros/MermaidDiagramEditor.git |
| Default target branch | main |
| Review artifact type | PR |

## MR Adapter

**Status**: configured
**Adapter**: gh CLI
**Instructions**: Create the pull request with `gh pr create --base main --head <branch> --title <title> --body-file <body>`; list with `gh pr list`, read a body with `gh pr view <id> --json body -q .body`.

## Complexity Scoring

**Status**: not configured
**Field**: not configured
**Format**: not configured
