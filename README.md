# Aplicație To Do — Vue 3

Aplicație de gestionare a sarcinilor realizată în Vue 3 (Options API) cu Vite.
Assignment 05 — Link Academy.

## Rulare locală

```bash
npm install
npm run dev
```

Aplicația pornește pe `http://localhost:5173`.

Pentru varianta de producție:

```bash
npm run build
npm run preview
```

## Funcționalități

- listă de sarcini afișată dinamic cu `v-for` și `:key` unic;
- adăugarea unei sarcini noi cu `v-model` și alegerea priorității (Ridicată / Medie / Scăzută);
- validarea inputului gol — sarcina fără denumire nu este adăugată, iar utilizatorul primește un mesaj;
- marcarea sarcinii ca finalizată și revenirea la starea activă;
- ștergerea sarcinii din listă;
- afișare condițională: mesaj când nu există sarcini, stil diferit pentru sarcinile finalizate,
  evidențiere vizuală pentru prioritatea ridicată;
- filtrare după status (Toate / Active / Finalizate) și după prioritate;
- salvarea sarcinilor în `localStorage`, astfel încât lista rămâne după reîncărcarea paginii;
- temă deschisă și temă întunecată, în funcție de setarea sistemului.

## Structura proiectului

```
src/
├── App.vue                    # componenta principală: starea aplicației și metodele
├── main.js                    # punctul de intrare
├── assets/
│   └── main.css               # tokenii de design și stilurile globale
└── components/
    ├── TaskForm.vue           # formularul de adăugare (input + prioritate + validare)
    ├── TaskFilters.vue        # filtrarea după status și prioritate
    └── TaskItem.vue           # afișarea unei singure sarcini (primește datele prin props)
```

## Fluxul de date

Starea (lista de sarcini) este păstrată în `App.vue`. Componentele copil primesc datele prin
props și comunică înapoi prin evenimente:

| Componentă  | Props                                        | Evenimente emise                            |
| ----------- | -------------------------------------------- | ------------------------------------------- |
| `TaskItem`  | `task`                                       | `toggle-complete`, `delete-task`            |
| `TaskForm`  | —                                            | `add-task`                                  |
| `TaskFilters` | `statusFilter`, `priorityFilter`, `visibleCount` | `update:statusFilter`, `update:priorityFilter` |

Fiecare sarcină are forma:

```js
{ id: 1, title: 'Învață bazele Vue', completed: true, priority: 'High' }
```

## Directive Vue utilizate

`v-for`, `v-if` / `v-else`, `v-show`, `v-model`, `v-bind` (`:task`, `:key`, `:class`),
`v-on` (`@click`, `@submit.prevent`, `@input`).
