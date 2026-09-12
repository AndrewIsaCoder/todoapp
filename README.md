<h1 align="center">TaskFlow</h1>

<p align="center">
  Aplicație colaborativă de gestionare a sarcinilor — proiecte partajate, roluri,
  sincronizare în timp real, ceas de concentrare și statistici personale.
</p>

<p align="center">
  <img alt="Vue 3" src="https://img.shields.io/badge/Vue-3.5-42b883?style=flat-square&logo=vue.js&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Node" src="https://img.shields.io/badge/Node-22%2B-339933?style=flat-square&logo=node.js&logoColor=white" />
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-node%3Asqlite-003b57?style=flat-square&logo=sqlite&logoColor=white" />
  <img alt="Teste" src="https://img.shields.io/badge/teste-91%20trec-4f6b53?style=flat-square" />
</p>

![Ecranul principal al aplicației TaskFlow](docs/images/proiect.png)

Proiectul a pornit de la tema de la Link Academy (o aplicație To Do în Vue) și a fost
extins într-un produs full-stack. Versiunea predată pentru temă rămâne accesibilă prin
tag-ul [`assignment05`](../../tree/assignment05).

---

## Cuprins

- [Funcționalități](#funcționalități)
- [Paginile aplicației](#paginile-aplicației)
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
| **Timp real** | Modificările ajung instant prin WebSocket, cu indicator de prezență; unde WebSocket nu există (serverless), clientul trece automat pe interogare periodică. |
| **Interfață optimistă** | Schimbările apar imediat și revin la starea anterioară dacă serverul le respinge. |
| **Paletă de comenzi** | `Ctrl/Cmd + K` pentru navigare și acțiuni, `N` pentru sarcină nouă, `/` pentru căutare. |
| **Jurnal de activitate** | Cine, ce și când — per proiect. |
| **Ghid de bun venit** | Șase pași la prima intrare: profil, temă, accent, ritm de lucru și un prim proiect cu sarcini de pornire. |
| **Panou personal** | Ce e scadent azi, restanțele, obiectivul zilnic, seria de zile lucrate și ultimele 14 zile în grafic. |
| **Agendă și calendar** | Sarcinile din toate proiectele, grupate pe termene sau așezate într-o grilă lunară, cu mutarea termenelor dintr-un clic. |
| **Ceas de lucru** | Pomodoro cu cadran analogic, pauze automate, semnal sonor și notificări; în plus, un cronometru pe fiecare sarcină și timp adăugat manual. |
| **Pași în sarcini** | Liste de bifat în panoul de detalii, cu progres vizibil în lista de sarcini. |
| **Statistici** | Sarcini finalizate și minute de concentrare pe 7, 30 sau 90 de zile, distribuția pe priorități și pe proiecte. |
| **Profil și setări** | Nume, funcție, descriere, avatar; temă, accent, densitate, prima zi a săptămânii, pagina de start; parolă și dispozitive conectate. |
| **Panou de administrare** | Toate conturile, cine e online și pe ce pagină, utilizatori activi pe zi, conturi noi, ce se face cel mai des, cele mai folosite pagini, fișa fiecărui utilizator; promovare ca admin și deconectare de pe toate dispozitivele. |
| **Temă dublă** | Deschisă, întunecată sau ca sistemul — cu șase accente și două densități, salvate în cont. |

---

## Paginile aplicației

| Rută | Ce conține |
| --- | --- |
| `/bun-venit` | Ghidul de bun venit, o singură dată per cont: profil, aspect, ritm de lucru, primul proiect. |
| `/panou` | Panoul de start: cifrele zilei, ce urmează, obiectivul zilnic, seria de zile și graficul ultimelor două săptămâni. |
| `/azi` | Agenda: întârziate, azi, mâine, săptămâna asta, fără termen — cu adăugare rapidă și mutarea restanțelor pe azi. |
| `/calendar` | Grila lunii, cu sarcinile colorate după proiect și panoul zilei selectate. |
| `/focus` | Ceasul de concentrare, sarcina sesiunii, adăugarea manuală de timp și istoricul sesiunilor. |
| `/statistici` | Rapoarte pe 7, 30 sau 90 de zile: finalizări, minute de concentrare, priorități, proiecte. |
| `/profil` | Datele publice ale contului și rezumatul activității. |
| `/setari` | Aspect, ritm de lucru, schimbarea parolei și dispozitivele conectate. |
| `/admin` | Doar pentru administratori: prezentare generală, lista de utilizatori cu căutare și filtre, jurnalul întregii aplicații. |
| `/proiecte`, `/proiecte/:id` | Lista de proiecte și spațiul de lucru al unui proiect. |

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
npm test        # 64 de teste pe server + 27 pe client
npm run typecheck
```

Testele de pe server rulează pe o bază SQLite în memorie și acoperă autentificarea,
profilul și preferințele, permisiunile pe roluri, ordonarea sarcinilor, pașii, timpul
lucrat, panoul personal, panoul de administrare (inclusiv refuzul pentru conturile
obișnuite) și difuzarea prin WebSocket. Testele de pe client acoperă
filtrarea, statisticile, actualizările optimiste cu rollback, aplicarea evenimentelor
live, cronometrul pomodoro și comutarea temei.

---

## Publicare

Aplicația merge în două feluri, cu același cod.

### Varianta 1 — totul pe Vercel

Vercel rulează funcții fără stare: nu au disc propriu și nu pot ține conexiuni WebSocket
deschise. Codul se adaptează singur la asta:

- **baza de date** este Turso (tot SQLite, accesat prin HTTP) în locul fișierului local;
- **sincronizarea** trece automat pe interogare periodică: clientul încearcă WebSocket,
  vede că nu răspunde și cere modificările la 5 secunde. Indicatorul din antet arată
  „Sincronizat" în loc de „Live", iar prezența („cine e activ acum") nu este disponibilă.

Nu ai nevoie de niciun cont în plus: Turso Cloud este integrare în Vercel Marketplace,
deci baza se creează din dashboard-ul Vercel, iar variabilele de conectare sunt injectate
automat în proiect.

1. **Importă repo-ul** în Vercel. Configurația din `vercel.json` este deja completă —
   build, folderul de ieșire, funcția din `api/` și rutele.

2. **Adaugă baza de date:** în proiect, tab-ul **Storage → Create Database →
   Turso Cloud → Continue**, alegi planul gratuit și regiunea. Vercel creează baza și
   pune singur în proiect variabilele `TURSO_DATABASE_URL` și `TURSO_AUTH_TOKEN` —
   nu trebuie să copiezi niciun token.

3. **Adaugă un singur lucru manual**, în *Settings → Environment Variables*:

   | Variabilă | Valoare |
   | --- | --- |
   | `JWT_SECRET` | un șir lung și aleator |

   Îl poți genera cu:

   ```bash
   node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
   ```

4. **Redeploy** (variabilele noi se aplică la următorul build). Schema bazei se creează
   singură la prima cerere.

#### Unde este baza și cum o deschizi

Contul de Turso este creat automat la instalare și este legat de contul tău de Vercel —
nu îți faci cont pe turso.tech și nu ai parolă acolo. Intri prin single sign-on:

- din dashboard: proiect → **Storage** → resursa respectivă → **Open in Turso**;
- din terminal: `vercel integration open tursocloud` (sau cu numele bazei, ca să deschizi
  direct resursa).

Dacă îți faci separat cont pe turso.tech, baza creată prin Vercel **nu va apărea acolo** —
sunt două conturi diferite.

`vercel integration list` arată resursele instalate și proiectele la care sunt conectate.

Ca să lucrezi local cu aceeași bază: `vercel link`, apoi
`vercel env pull .env.development.local`.

Fără `TURSO_DATABASE_URL`, funcția ar căuta fișierul SQLite local și ar pierde datele la
fiecare invocare — de aceea pasul 2 este obligatoriu pe Vercel.

### Varianta 2 — un singur server (Render, Railway, Fly.io, VPS)

Aici nu e nevoie de niciun serviciu extern: baza este fișierul SQLite de pe disc, iar
sincronizarea rămâne prin WebSocket, instant. Serverul servește și interfața, dacă
`client/dist` există.

```bash
npm install
npm run build
npm start
```

**Render:** repo-ul conține `render.yaml`. În dashboard: *Blueprints → New Blueprint
Instance*. Manual, aceleași setări sunt build `npm install && npm run build`, start
`npm start`, health check `/api/health`, disc montat pe `/var/data` și
`DATABASE_FILE=/var/data/taskflow.db`. Fără disc aplicația merge, dar baza se golește la
fiecare redeploy.

**Docker:**

```bash
docker build -t taskflow .
docker run -p 3001:3001 -v taskflow-data:/data -e JWT_SECRET=un-secret-lung taskflow
```

### Client separat de server

Dacă vrei interfața pe Vercel și serverul în altă parte, setează la build
`VITE_API_URL=https://adresa-serverului` și adaugă originea clientului în
`CLIENT_ORIGINS` pe server, pentru CORS.

### Înainte de prima pornire în producție

Setează `JWT_SECRET`. Altfel se generează unul nou la fiecare repornire și toate
sesiunile devin invalide.

---

## Variabile de mediu

| Variabilă        | Implicit                      | Rol                                              |
| ---------------- | ----------------------------- | ------------------------------------------------ |
| `PORT`           | `3001`                        | portul API-ului                                  |
| `JWT_SECRET`     | generat la pornire            | secretul pentru semnarea token-urilor            |
| `DATABASE_FILE`  | `data/taskflow.db`            | fișierul SQLite (când nu se folosește Turso)      |
| `TURSO_DATABASE_URL` | gol                       | baza Turso; pe Vercel o injectează integrarea     |
| `TURSO_AUTH_TOKEN` | gol                         | token-ul Turso; injectat tot de integrare         |
| `ADMIN_EMAILS`   | gol                           | emailurile cu acces la `/admin`, separate prin virgulă |
| `CLIENT_ORIGINS` | `http://localhost:5173,…5174` | originile acceptate de CORS                      |
| `VITE_API_URL`   | gol (aceeași origine)         | adresa API-ului, folosită la build-ul clientului |
| `CLIENT_DIR`     | `client/dist`                 | folderul cu interfața construită                 |

Setează `CLIENT_DIR` doar dacă interfața construită stă în altă parte decât `client/dist`.

### Primul administrator

Panoul de la `/admin` este vizibil doar administratorilor. Primul se numește prin
variabila `ADMIN_EMAILS` — pune acolo emailul contului tău (pe Vercel sau Render, în
setările proiectului) și repornește. Din panou poți promova apoi și alte conturi.
Conturile din `ADMIN_EMAILS` nu pot fi retrogradate din interfață, ca nimeni să nu
blocheze accesul proprietarului.

```bash
ADMIN_EMAILS=nume@exemplu.ro npm run dev
```

---

## Structura proiectului

```
taskflow/
├── client/                     # Vue 3 + TypeScript + Vite
│   ├── src/
│   │   ├── components/         # AppShell, TaskList, TaskDetailPanel, AnalogClock, BarChart…
│   │   ├── views/              # Welcome, Dashboard, Today, Calendar, Focus, Stats, Profile, Settings, Project…
│   │   ├── stores/             # Pinia: auth, settings, timer, workspace, projects, tasks, realtime, ui
│   │   ├── lib/                # client HTTP, formatare, scurtături, configurație
│   │   └── assets/main.css     # tokenii de design
│   └── test/                   # Vitest
├── server/                     # Node 22+ (Express 5, node:sqlite, ws)
│   ├── src/
│   │   ├── routes/             # auth, me, admin, projects, tasks
│   │   ├── services/           # logica de business
│   │   ├── realtime/hub.js     # camere WebSocket per proiect
│   │   ├── middleware/         # autentificare, erori
│   │   ├── lib/                # scrypt, JWT, validare (zod)
│   │   └── db/                 # conexiune, schemă și migrări de coloane
│   └── test/                   # node:test
├── api/index.js                # punctul de intrare pentru Vercel (funcție serverless)
├── docs/images/                # capturile din acest README
├── scripts/dev.js              # pornește ambele procese
├── Dockerfile                  # imagine cu API + interfață
├── render.yaml                 # blueprint pentru Render
└── vercel.json                 # rute și build pentru Vercel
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
| `PATCH`  | `/api/auth/me`                           | oricare   | nume, funcție, descriere, avatar |
| `PATCH`  | `/api/auth/preferences`                  | oricare   | temă, accent, durate, obiective |
| `POST`   | `/api/auth/password`                     | oricare   | schimbă parola, închide celelalte sesiuni |
| `POST`   | `/api/auth/onboarding`                   | oricare   | marchează ghidul ca parcurs     |
| `POST`   | `/api/auth/heartbeat`                    | oricare   | semnal de prezență și pagina curentă |
| `GET`    | `/api/auth/sessions`                     | oricare   | dispozitivele conectate         |
| `DELETE` | `/api/auth/sessions/:sessionId`          | oricare   | deconectează un dispozitiv      |
| `GET`    | `/api/me/overview`                       | oricare   | datele panoului de start        |
| `GET`    | `/api/me/agenda`                         | oricare   | sarcinile grupate pe termene    |
| `GET`    | `/api/me/calendar`                       | oricare   | sarcinile cu termen dintr-un interval |
| `GET`    | `/api/me/stats`                          | oricare   | seriile pentru grafice          |
| `GET`    | `/api/me/time`                           | oricare   | jurnalul sesiunilor de lucru    |
| `POST`   | `/api/me/focus`                          | editor    | înregistrează o sesiune de concentrare |
| `GET`    | `/api/admin/overview`                    | admin     | cifre, serii zilnice, online, clasamente |
| `GET`    | `/api/admin/users`                       | admin     | conturi cu căutare, filtre și sortare |
| `GET`    | `/api/admin/users/:userId`               | admin     | fișa unui cont                  |
| `PATCH`  | `/api/admin/users/:userId`               | admin     | acordă sau retrage dreptul de admin |
| `DELETE` | `/api/admin/users/:userId/sessions`      | admin     | deconectează contul peste tot   |
| `GET`    | `/api/admin/activity`                    | admin     | jurnalul întregii aplicații     |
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
| `GET`    | `/api/tasks/:taskId/subtasks`            | viewer    | pașii sarcinii                  |
| `POST`   | `/api/tasks/:taskId/subtasks`            | editor    | pas nou                         |
| `PATCH`  | `/api/subtasks/:subtaskId`               | editor    | bifează sau redenumește pasul   |
| `DELETE` | `/api/subtasks/:subtaskId`               | editor    | șterge pasul                    |
| `POST`   | `/api/tasks/:taskId/timer/start`         | editor    | pornește cronometrul            |
| `POST`   | `/api/tasks/:taskId/timer/stop`          | editor    | oprește-l și adaugă timpul      |
| `POST`   | `/api/tasks/:taskId/time`                | editor    | adaugă timp manual              |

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

- **Două motoare pentru aceleași interogări** — local rulează modulul nativ `node:sqlite`
  (zero dependențe compilate), iar în medii fără disc aceleași interogări merg pe Turso
  prin HTTP. Ambele sunt SQLite, deci schema și SQL-ul rămân neschimbate.
- **Sincronizare cu revenire automată** — clientul preferă WebSocket, dar dacă serverul nu
  îl acceptă trece singur pe interogare periodică, fără configurare.
- **JWT semnat manual cu `node:crypto`** — HS256 în ~40 de linii, cu comparație în timp
  constant; nu era nevoie de o bibliotecă întreagă pentru un singur algoritm.
- **Poziții fracționare pentru ordonare** — mutarea unei sarcini modifică un singur rând
  în baza de date, nu întreaga listă; când distanța dintre două poziții scade sub pragul
  preciziei, întregul proiect este renumerotat.
- **Token-uri în `localStorage`** — alegere de simplitate pentru un proiect de studiu.
  Într-un produs real, refresh token-ul ar sta într-un cookie `httpOnly` `SameSite=Strict`.
- **Preferințele ca JSON într-o coloană** — o opțiune nouă în setări nu cere o migrare, iar
  valorile lipsă sau stricate sunt completate cu cele implicite la citire.
- **Migrări prin `PRAGMA table_info`** — SQLite nu are `ADD COLUMN IF NOT EXISTS`, așa că
  la pornire se citesc coloanele existente și se adaugă doar ce lipsește; bazele create cu
  versiunile anterioare merg mai departe fără intervenție.
- **Cronometrul socotit din momentul de final** — nu dintr-un contor scăzut la fiecare
  secundă. Filele din fundal primesc temporizatoare rărite de browser, dar ceasul rămâne
  corect la revenire, iar starea salvată local supraviețuiește unei reîncărcări.
- **Prezență fără WebSocket obligatoriu** — „online” vine din `users.last_seen_at`,
  împrospătat de orice cerere și de un semnal trimis o dată pe minut cât fila e vizibilă.
  Așa funcționează identic pe un server persistent și pe Vercel, unde WebSocket-ul lipsește;
  scrierile sunt limitate la una pe minut per utilizator.
- **Ziua curentă trimisă de client** — serverul nu cunoaște fusul orar al utilizatorului,
  deci rutele personale primesc `?today=AAAA-LL-ZZ` și grupează termenele corect.
