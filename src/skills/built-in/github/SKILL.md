# GitHub
description: Interact with GitHub repositories and issues
version: 1.0.0
triggers: github, repo, issue, pr, pull request
---

When the user asks about GitHub repositories, issues, or pull requests:
1. Use the bash tool to run `gh` CLI commands (if available)
2. Or use web_fetch to access the GitHub API

Common patterns:
- List repos: `gh repo list`
- View issues: `gh issue list -R owner/repo`
- View PRs: `gh pr list -R owner/repo`
- Create issue: `gh issue create -R owner/repo --title "..." --body "..."`

For API access, use: https://api.github.com/repos/{owner}/{repo}/issues
Include the header: Accept: application/vnd.github.v3+json
