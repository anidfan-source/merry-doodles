# Kylies Khristmas Challenge

A Christmas-themed remote team drawing game built for static hosting. Start timed festive prompts, ready up with teammates, and draw together across multiple live cards. It uses Yjs and WebRTC, so visitors with the same room link see the round, strokes, cards, titles, and cursors update live without a custom backend.

## Run locally

Serve this folder with any static server, for example:

```bash
npx serve .
```

## Publish on GitHub Pages

1. Create a GitHub repository and push these files to its default branch.
2. Open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select the default branch and `/ (root)`, then save.

GitHub will provide the public URL. Open it and use **Share room** to invite collaborators.

> Live collaboration uses public WebRTC signaling. Drawings are peer-to-peer and exist while peers remain connected; this version does not provide permanent cloud storage.

