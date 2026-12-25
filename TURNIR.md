# Turnir mod

**Kako se igra:** sačuvaj deck, pa "Create tournament" ili upiši kod i "Join tournament". Admin pokreće kad ima 3-8 igrača.

## GitHub
1. Raspakuj zip. U svom postojećem repozitoriju zamijeni fajlove sadržajem foldera (`node_modules` se ne šalje).
2. `git add -A && git commit -m "Turnir mod" && git push`
   (ili na github.com: Add file > Upload files, prevuci sadržaj foldera, Commit).

## Render
- Postojeći servis: sam se redeploya (ili Manual Deploy > Deploy latest commit).
- Novi: New > Web Service > repo, Build `npm install`, Start `npm start`.
- Ne pravi deploy dok traje turnir: turniri su u memoriji i restart ih briše.

## Testovi
`npm install && npm test` (samo turnir: `npm run test:tournament`).

Opcione varijable: `TOUR_GRACE_MS` (rok za povratak, 120000), `TOUR_NEXT_MS` (pauza među kolima, 5000).
