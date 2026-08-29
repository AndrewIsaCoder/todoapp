<h1 align="center">TaskFlow</h1>

<p align="center">
  Aplicație colaborativă de gestionare a sarcinilor — proiecte partajate, roluri,
  sincronizare în timp real și jurnal de activitate.
</p>

<p align="center">
  <img alt="Vue 3" src="https://img.shields.io/badge/Vue-3.5-42b883?style=flat-square&logo=vue.js&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Node" src="https://img.shields.io/badge/Node-22%2B-339933?style=flat-square&logo=node.js&logoColor=white" />
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-node%3Asqlite-003b57?style=flat-square&logo=sqlite&logoColor=white" />
  <img alt="Teste" src="https://img.shields.io/badge/teste-45%20trec-4f6b53?style=flat-square" />
</p>

![Ecranul principal al aplicației TaskFlow](docs/images/proiect.png)

Proiectul a pornit de la tema de la Link Academy (o aplicație To Do în Vue) și a fost
extins într-un produs full-stack. Versiunea predată pentru temă rămâne accesibilă prin
tag-ul [`assignment05`](../../tree/assignment05).

---

## Cuprins

- [Funcționalități](#funcționalități)
- [Capturi](#capturi)
- [Pornire](#pornire)
- [Verificare](#verificare)
- [Publicare](#publicare)
- [Variabile de mediu](#variabile-de-mediu)
- [Structura proiectului](#structura-proiectului)
- [API](#api)
- [WebSocket](#websocket)
- [Decizii de implementare](#decizii-de-implementare)

---

## Funcționalități

| | |
| --- | --- |
| **Conturi** | Înregistrare și autentificare, parole stocate cu scrypt, sesiuni cu refresh token rotativ și revocare la logout. |
| **Proiecte partajate** | Membri cu rol de `owner`, `editor` sau `viewer`; drepturile sunt verificate pe server la fiecare cerere. |
| **Sarcini** | Titlu, notițe, prioritate, termen, responsabil, etichete și comentarii. |
| **Ordonare manuală** | Drag & drop cu poziții fracționare, alternativă la tastatură (`Alt` + săgeți) și reechilibrare automată. |
| **Timp real** | Modificările ajung instant la ceilalți membri prin WebSocket, cu indicator de prezență. |
| **Interfață optimistă** | Schimbările apar imediat și revin la starea anterioară dacă serverul le respinge. |
| **Paletă de comenzi** | `Ctrl/Cmd + K` pentru navigare și acțiuni, `N` pentru sarcină nouă, `/` pentru căutare. |
| **Jurnal de activitate** | Cine, ce și când — per proiect. |
| **Temă dublă** | Deschisă și întunecată, layout responsive, suport pentru `prefers-reduced-motion`. |

---

## Capturi

### Panoul de detalii

Notițe, etichete, responsabil, termen și comentarii — totul într-un panou care se deschide
peste listă, cu adresă proprie în URL (deci poate fi trimis ca link).

![Panoul de detalii al unei sarcini](docs/images/detalii-sarcina.png)

### Paleta de comenzi

`Ctrl + K` deschide căutarea peste proiecte, sarcini și acțiuni, navigabilă din săgeți.

![Paleta de comenzi](docs/images/paleta-comenzi.png)

### Jurnal de activitate

Fiecare acțiune este înregistrată cu autor și moment, inclusiv cele ale colegilor.

![Jurnalul de activitate în tema întunecată](docs/images/activitate.png)

### Membri și roluri

Proprietarul adaugă membri după email și le schimbă rolul; ceilalți văd doar componența echipei.

![Panoul cu membrii proiectului](docs/images/membri.png)

### Tema întunecată

Se schimbă automat după setarea sistemului, fără niciun comutator de apăsat.

![Aceeași listă în tema întunecată](docs/images/proiect-dark.png)

### Lista de proiecte

![Lista de proiecte](docs/images/proiecte.png)

### Autentificare

![Ecranul de autentificare](docs/images/autentificare.png)

---

## Pornire

Ai nevoie de **Node.js 22.5 sau mai nou** — backend-ul folosește modulul nativ
`node:sqlite`, deci baza de date nu cere nicio dependență compilată.

```bash
npm install
npm run dev
```

Comanda pornește simultan API-ul (`http://localhost:3001`) și clientul
(`http://localhost:5173`), cu log-uri prefixate `[api]` și `[web]`.

Le poți porni și separat:

```bash
npm run dev:server
npm run dev:client
```

Pentru producție:

```bash
npm run build   # construiește clientul în client/dist
npm start       # pornește API-ul
```

---

## Verificare

```bash
npm test        # 30 de teste pe server + 15 pe client
npm run typecheck
```

Testele de pe server rulează pe o bază SQLite în memorie și acoperă autentificarea,
permisiunile pe roluri, ordonarea sarcinilor și difuzarea prin WebSocket. Testele de pe
client acoperă filtrarea, statisticile, actualizările optimiste cu rollback și aplicarea
evenimentelor live.

---

## Publicare

Aplicația are două părți care se publică diferit.

**Clientul** este un site static. Pe Vercel, configurația din `vercel.json` este deja
inclusă — proiectul fiind un monorepo, build-ul scrie în `client/dist`, nu în `dist`:

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "client/dist",
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

Regula de `rewrites` este necesară pentru că routerul folosește istoricul browserului:
fără ea, un refresh pe `/proiecte/<id>` ar întoarce 404.

**Serverul nu poate rula pe Vercel.** Platformele serverless nu păstrează fișiere între
cereri (baza SQLite s-ar pierde) și nu țin conexiuni WebSocket deschise (sincronizarea în
timp real nu ar funcționa). Serverul are nevoie de un host cu proces persistent și disc:
Railway, Render, Fly.io, o mașină virtuală sau un container Docker.

După ce serverul este publicat, clientul trebuie să știe unde să îl caute. Setează
variabila la momentul build-ului (în Vercel: *Settings → Environment Variables*):

```
VITE_API_URL=https://adresa-serverului
```

Fără ea, clientul cere `/api` de pe propria origine — corect în dezvoltare (unde Vite face
proxy) și când ambele sunt servite de același host, dar greșit când sunt separate.
Adaugă și originea clientului în `CLIENT_ORIGINS` pe server, pentru CORS.

Cel mai simplu este să publici totul pe un singur host: `npm run build` produce
`client/dist`, pe care îl poți servi cu același Node care rulează API-ul.

---

## Variabile de mediu

| Variabilă        | Implicit                      | Rol                                              |
| ---------------- | ----------------------------- | ------------------------------------------------ |
| `PORT`           | `3001`                        | portul API-ului                                  |
| `JWT_SECRET`     | generat la pornire            | secretul pentru semnarea token-urilor            |
| `DATABASE_FILE`  | `data/taskflow.db`            | fișierul SQLite                                  |
| `CLIENT_ORIGINS` | `http://localhost:5173,…5174` | originile acceptate de CORS                      |
| `VITE_API_URL`   | gol (aceeași origine)         | adresa API-ului, folosită la build-ul clientului |

În producție setează `JWT_SECRET`; altfel se generează unul nou la fiecare repornire și
toate sesiunile devin invalide.

---

## Structura proiectului

```
taskflow/
├── client/                     # Vue 3 + TypeScript + Vite
│   ├── src/
│   │   ├── components/         # AppShell, TaskList, TaskDetailPanel, CommandPalette…
│   │   ├── views/              # Login, Register, Projects, Project, NotFound
│   │   ├── stores/             # Pinia: auth, projects, tasks, realtime, ui
│   │   ├── lib/                # client HTTP, formatare, scurtături, configurație
│   │   └── assets/main.css     # tokenii de design
│   └── test/                   # Vitest
├── server/                     # Node 22+ (Express 5, node:sqlite, ws)
│   ├── src/
│   │   ├── routes/             # auth, projects, tasks
│   │   ├── services/           # logica de business
│   │   ├── realtime/hub.js     # camere WebSocket per proiect
│   │   ├── middleware/         # autentificare, erori
│   │   ├── lib/                # scrypt, JWT, validare (zod)
│   │   └── db/                 # conexiune + schema SQL
│   └── test/                   # node:test
├── docs/images/                # capturile din acest README
└── scripts/dev.js              # pornește ambele procese
```

---

## API

Toate rutele, cu excepția celor de autentificare, cer antetul
`Authorization: Bearer <access token>`.

| Metodă   | Rută                                     | Rol minim | Descriere                       |
| -------- | ---------------------------------------- | --------- | ------------------------------- |
| `POST`   | `/api/auth/register`                     | —         | cont nou                        |
| `POST`   | `/api/auth/login`                        | —         | autentificare                   |
| `POST`   | `/api/auth/refresh`                      | —         | rotește perechea de token-uri   |
| `POST`   | `/api/auth/logout`                       | —         | revocă sesiunea                 |
| `GET`    | `/api/auth/me`                           | oricare   | utilizatorul curent             |
| `GET`    | `/api/projects`                          | oricare   | proiectele utilizatorului       |
| `POST`   | `/api/projects`                          | oricare   | proiect nou                     |
| `GET`    | `/api/projects/:id`                      | viewer    | proiectul și membrii lui        |
| `PATCH`  | `/api/projects/:id`                      | editor    | nume, culoare, arhivare         |
| `DELETE` | `/api/projects/:id`                      | owner     | șterge proiectul                |
| `POST`   | `/api/projects/:id/members`              | owner     | adaugă un membru după email     |
| `PATCH`  | `/api/projects/:id/members/:memberId`    | owner     | schimbă rolul                   |
| `DELETE` | `/api/projects/:id/members/:memberId`    | owner     | elimină membrul                 |
| `GET`    | `/api/projects/:id/activity`             | viewer    | jurnalul de activitate          |
| `GET`    | `/api/projects/:id/tasks`                | viewer    | sarcinile și etichetele         |
| `POST`   | `/api/projects/:id/tasks`                | editor    | sarcină nouă                    |
| `PATCH`  | `/api/tasks/:taskId`                     | editor    | modifică sarcina                |
| `POST`   | `/api/tasks/:taskId/move`                | editor    | reordonează                     |
| `DELETE` | `/api/tasks/:taskId`                     | editor    | șterge sarcina                  |
| `GET`    | `/api/tasks/:taskId/comments`            | viewer    | comentariile sarcinii           |
| `POST`   | `/api/tasks/:taskId/comments`            | editor    | comentariu nou                  |

Erorile au întotdeauna aceeași formă:

```json
{ "error": { "code": "forbidden", "message": "Ai doar drept de vizualizare în acest proiect" } }
```

---

## WebSocket

Clientul se conectează la `ws://localhost:3001/ws?token=<access token>`, apoi trimite
`{ "type": "subscribe", "projectId": "…" }`. Serverul verifică apartenența la proiect și
difuzează evenimentele `task.created`, `task.updated`, `task.deleted`, `tasks.reordered`,
`labels.changed`, `comments.changed`, `members.changed`, `project.updated`,
`project.deleted` și `presence.changed`.

Cererea HTTP care a produs modificarea trimite antetul `X-Connection-Id`, astfel încât
autorul ei să nu primească înapoi propriul eveniment peste actualizarea optimistă deja
aplicată local.

---

## Decizii de implementare

- **`node:sqlite` în locul unui driver extern** — zero dependențe native, deci `npm install`
  funcționează identic pe Windows, macOS și Linux.
- **JWT semnat manual cu `node:crypto`** — HS256 în ~40 de linii, cu comparație în timp
  constant; nu era nevoie de o bibliotecă întreagă pentru un singur algoritm.
- **Poziții fracționare pentru ordonare** — mutarea unei sarcini modifică un singur rând
  în baza de date, nu întreaga listă; când distanța dintre două poziții scade sub pragul
  preciziei, întregul proiect este renumerotat.
- **Token-uri în `localStorage`** — alegere de simplitate pentru un proiect de studiu.
  Într-un produs real, refresh token-ul ar sta într-un cookie `httpOnly` `SameSite=Strict`.
