# Anime Crowd Guess
1. Install Node.js 18+ from nodejs.org.
2. Local: `npm install`, then `npm start`, open http://localhost:3000
3. GitHub: create a new repository, "Add file > Upload files", upload the contents of this folder (without node_modules).
4. Render: New > Web Service, connect the repo. Build command `npm install`, start command `npm start`. No environment variables are needed (Render sets PORT). Keep 1 instance.
5. Test: create a room in one tab, join from other tabs or phones.
6. Questions: edit `questions.json` (`question`, and 3 `options` with `text` and `imageUrl`), then commit.

Troubleshooting: a missing image shows the name instead (use a direct .jpg/.png link). On the free plan the first load can be slow, and a restart deletes all rooms. Check Render logs if the service does not start (usually a JSON typo in questions.json).
