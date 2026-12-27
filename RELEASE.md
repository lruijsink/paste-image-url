# Release 0.1.1

The local archive is `paste-image-url-0.1.1.zip`.

The repository is pushed to GitHub. `.github/workflows/release.yml` builds and attests `main.js` and `manifest.json` when a tag is pushed, then creates a draft GitHub release.

Before publishing an update, complete these steps yourself:

- Commit and push the workflow and dependency changes.
- In GitHub **Settings → Actions → General → Workflow permissions**, select **Read and write permissions** if needed.
- Create an annotated git tag matching `manifest.json` and push it.
- Wait for the workflow, add release notes, and publish the draft release.
- Submit or update the repository through Obsidian Community Plugins.
