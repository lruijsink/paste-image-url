# Paste Image URL

Automatically converts pasted image URLs into Markdown images.

## Install

[Install from the Obsidian Community directory](https://community.obsidian.md/plugins/paste-image-url).

## Features

- Automatically converts pasted image URLs to Markdown images.
- Undo, Backspace, or Delete immediately after pasting restores the original URL text if you want the link instead.
- Does not fetch web content to detect images; it only inspects the URL, helping protect privacy and security.

## Details

- Recognizes common image filename extensions in HTTP(S) URLs.
- Converts Markdown image links to images with alt text and leaves existing Markdown images unchanged.
- Adds a separating space before an image tag when needed after a word or link, without adding one after the tag.
- Considers the text around the cursor when pasting after or inside links.
- Leaves non-image links and extensionless URLs to Obsidian's normal behavior.

## Develop

### Build and test

```sh
npm install
npm run typecheck
npm test
npm run build
```

Use `npm run dev` for a watch build.

### Install in a local vault

Copy `main.js` and `manifest.json` into `.obsidian/plugins/paste-image-url` in your vault, then enable **Paste Image URL** in Obsidian's community plugin settings.

## License

MIT; see [LICENSE](LICENSE).
