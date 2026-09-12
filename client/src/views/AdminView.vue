<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AdminUserPanel from '@/components/AdminUserPanel.vue'
import AppAvatar from '@/components/AppAvatar.vue'
import AppShell from '@/components/AppShell.vue'
import BarChart from '@/components/BarChart.vue'
import LineChart from '@/components/LineChart.vue'
import StatTile from '@/components/StatTile.vue'
import { api, ApiError } from '@/lib/api'
import {
  actionLabel,
  describeActivity,
  formatDuration,
  formatRelativeTime,
  pageLabel
} from '@/lib/format'
import { useAdminStore, type UserFilter, type UserSort } from '@/stores/admin'
import { useUiStore } from '@/stores/ui'
import type { AdminFeedEntry } from '@/types'

/**
 * Panoul de administrare: câte conturi există, cine e online, ce se face cel
 * mai des în aplicație și fișa fiecărui utilizator.
 */
const admin = useAdminStore()
const ui = useUiStore()
const route = useRoute()
const router = useRouter()

type Tab = 'overview' | 'users' | 'activity'

const tabs: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Prezentare' },
  { id: 'users', label: 'Utilizatori' },
  { id: 'activity', label: 'Activitate' }
]

const tab = computed<Tab>(() => {
  const value = route.query.tab
  return value === 'users' || value === 'activity' ? value : 'overview'
})

const selectedUser = computed(() => (typeof route.query.user === 'string' ? route.query.user : null))

const feed = ref<AdminFeedEntry[]>([])
const now = ref(Date.now())

/** Păstrează tab-ul și contul deschis în adresă, ca reîncărcarea să nu le piardă. */
function setQuery(changes: Record<string, string | undefined>) {
  router.replace({ query: { ...route.query, ...changes } })
}

const openUser = (userId: string) => setQuery({ user: userId })
const closeUser = () => setQuery({ user: undefined })

/* ---------------------------------------------------------------
   Încărcare și împrospătare automată
--------------------------------------------------------------- */
async function load(target: Tab = tab.value) {
  try {
    if (target === 'overview') await admin.fetchOverview()
    if (target === 'users') await admin.fetchUsers()
    if (target === 'activity') {
      const data = await api.get<{ activity: AdminFeedEntry[] }>('/api/admin/activity?limit=120')
      feed.value = data.activity
    }
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Datele nu au putut fi încărcate')
  }
}

let refresher: ReturnType<typeof setInterval> | null = null
let clock: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  load()

  // Cifrele de prezență se schimbă de la minut la minut; lista se împrospătează singură.
  refresher = setInterval(() => {
    if (document.visibilityState === 'visible') load()
  }, 30_000)
  clock = setInterval(() => (now.value = Date.now()), 5_000)
})

onUnmounted(() => {
  if (refresher) clearInterval(refresher)
  if (clock) clearInterval(clock)
  admin.closeUser()
})

watch(tab, (next) => load(next))
watch(() => admin.range, () => admin.fetchOverview())

watch(
  selectedUser,
  async (userId) => {
    if (!userId) return admin.closeUser()
    try {
      await admin.openUser(userId)
    } catch (error) {
      ui.error(error instanceof ApiError ? error.message : 'Contul nu a putut fi deschis')
      closeUser()
    }
  },
  { immediate: true }
)

/* --- Căutare cu întârziere, ca să nu trimitem o cerere la fiecare tastă --- */
let searchTimer: ReturnType<typeof setTimeout> | null = null

watch(
  () => admin.query.search,
  () => {
    if (searchTimer) clearTimeout(searchTimer)
    searchTimer = setTimeout(() => {
      admin.query.page = 0
      admin.fetchUsers()
    }, 300)
  }
)

watch(
  () => [admin.query.sort, admin.query.filter],
  () => {
    admin.query.page = 0
    admin.fetchUsers()
  }
)

function goToPage(page: number) {
  admin.query.page = page
  admin.fetchUsers()
}

/* ---------------------------------------------------------------
   Date derivate pentru grafice
--------------------------------------------------------------- */
const data = computed(() => admin.overview)
const totals = computed(() => data.value?.totals)

const shortDate = (iso: string) => `${iso.slice(8)}.${iso.slice(5, 7)}`

const activeSeries = computed(() =>
  (data.value?.series ?? []).map((day) => ({ label: shortDate(day.date), value: day.activeUsers }))
)

const completedSeries = computed(() =>
  (data.value?.series ?? []).map((day) => ({ label: shortDate(day.date), value: day.tasksCompleted }))
)

const signupBars = computed(() =>
  (data.value?.series ?? []).map((day, index, list) => ({
    label: index % Math.ceil(list.length / 8) === 0 ? shortDate(day.date) : '',
    caption: day.date,
    value: day.signups,
    highlight: index === list.length - 1
  }))
)

const maxAction = computed(() => Math.max(1, ...(data.value?.actions ?? []).map((entry) => entry.count)))
const maxPage = computed(() => Math.max(1, ...(data.value?.pages ?? []).map((entry) => entry.minutes || entry.visits)))

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0)

const updatedAgo = computed(() => {
  if (!data.value) return ''
  const seconds = Math.max(0, Math.round((now.value - new Date(data.value.generatedAt).getTime()) / 1000))
  return seconds < 10 ? 'chiar acum' : seconds < 60 ? `acum ${seconds} s` : formatRelativeTime(data.value.generatedAt)
})

const pages = computed(() => Math.max(1, Math.ceil(admin.total / admin.pageSize)))

const filters: { value: UserFilter; label: string }[] = [
  { value: 'all', label: 'Toți' },
  { value: 'online', label: 'Online' },
  { value: 'new', label: 'Noi (7 zile)' },
  { value: 'inactive', label: 'Inactivi 30 zile' },
  { value: 'admins', label: 'Administratori' }
]

const sorts: { value: UserSort; label: string }[] = [
  { value: 'newest', label: 'Cei mai noi' },
  { value: 'active', label: 'Văzuți recent' },
  { value: 'actions', label: 'Cele mai multe acțiuni' },
  { value: 'focus', label: 'Cel mai mult timp de lucru' },
  { value: 'name', label: 'Nume (A–Z)' },
  { value: 'oldest', label: 'Cei mai vechi' }
]
</script>

<template>
  <AppShell>
    <div class="page page--wide">
      <button type="button" class="drawer-toggle btn btn--outline" @click="ui.toggleSidebar(true)">
        Meniu
      </button>

      <header class="page-head">
        <div>
          <p class="eyebrow">Administrare</p>
          <h1 class="page-title">Panou de administrare</h1>
          <p class="page-sub">
            <span class="live">
              <span class="live__dot" />
              {{ totals?.online ?? 0 }} online acum
            </span>
            <template v-if="updatedAgo"> · actualizat {{ updatedAgo }}</template>
          </p>
        </div>

        <div class="head-actions">
          <div v-if="tab === 'overview'" class="segmented">
            <button
              v-for="days in [7, 30, 90]"
              :key="days"
              type="button"
              class="segmented__item"
              :class="{ 'segmented__item--active': admin.range === days }"
              @click="admin.range = days"
            >
              {{ days }} zile
            </button>
          </div>
          <button type="button" class="btn btn--outline" @click="load()">Reîmprospătează</button>
        </div>
      </header>

      <nav class="tabs">
        <button
          v-for="item in tabs"
          :key="item.id"
          type="button"
          class="tabs__item"
          :class="{ 'tabs__item--active': tab === item.id }"
          @click="setQuery({ tab: item.id === 'overview' ? undefined : item.id })"
        >
          {{ item.label }}
          <span v-if="item.id === 'users' && totals" class="tabs__count numeric">{{ totals.users }}</span>
        </button>
      </nav>

      <!-- ===================== Prezentare ===================== -->
      <template v-if="tab === 'overview'">
        <p v-if="admin.loadingOverview && !data" class="muted">Se încarcă…</p>

        <template v-else-if="data && totals">
          <ul class="tiles">
            <li>
              <StatTile
                label="Conturi"
                :value="totals.users"
                :hint="`+${totals.newWeek} în ultimele 7 zile`"
              />
            </li>
            <li>
              <StatTile
                label="Online acum"
                :value="totals.online"
                tone="ok"
                :hint="`${totals.openSessions} sesiuni deschise`"
              />
            </li>
            <li>
              <StatTile
                label="Activi azi"
                :value="totals.activeToday"
                :hint="`${totals.activeWeek} în 7 zile · ${totals.activeRange} în ${data.days}`"
              />
            </li>
            <li>
              <StatTile
                label="Conturi noi"
                :value="totals.newRange"
                tone="accent"
                :hint="`${totals.newToday} azi · ultimele ${data.days} de zile`"
              />
            </li>
          </ul>

          <ul class="mini">
            <li><strong class="numeric">{{ totals.projects }}</strong> proiecte active</li>
            <li>
              <strong class="numeric">{{ totals.tasks }}</strong> sarcini ·
              {{ percent(totals.completedTasks, totals.tasks) }}% finalizate
            </li>
            <li><strong class="numeric">{{ totals.overdueTasks }}</strong> întârziate</li>
            <li><strong class="numeric">{{ totals.comments }}</strong> comentarii</li>
            <li><strong class="numeric">{{ formatDuration(totals.focusSeconds) }}</strong> de concentrare</li>
            <li>
              <strong class="numeric">{{ percent(totals.onboarded, totals.users) }}%</strong>
              au terminat ghidul
            </li>
            <li><strong class="numeric">{{ totals.admins }}</strong> administratori</li>
          </ul>

          <div class="grid grid--charts">
            <section class="tile">
              <div class="section__head">
                <h2 class="section__title">Utilizatori activi pe zi</h2>
              </div>
              <LineChart :data="activeSeries" unit="utilizatori" :height="150" />
            </section>

            <section class="tile">
              <div class="section__head">
                <h2 class="section__title">Conturi create pe zi</h2>
                <span class="muted numeric">{{ totals.newRange }} în total</span>
              </div>
              <BarChart :data="signupBars" unit="conturi" :height="150" />
            </section>
          </div>

          <section class="tile section">
            <div class="section__head">
              <h2 class="section__title">Sarcini finalizate pe zi</h2>
              <span class="muted numeric">
                {{ data.series.reduce((sum, day) => sum + day.tasksCreated, 0) }} create ·
                {{ data.series.reduce((sum, day) => sum + day.tasksCompleted, 0) }} finalizate
              </span>
            </div>
            <LineChart :data="completedSeries" unit="sarcini" :height="120" color="var(--ok)" />
          </section>

          <div class="grid">
            <section class="tile section">
              <div class="section__head">
                <h2 class="section__title">Ce se face cel mai des</h2>
                <span class="muted">ultimele {{ data.days }} de zile</span>
              </div>

              <div v-for="entry in data.actions" :key="entry.type" class="meter">
                <span class="meter__label">{{ actionLabel(entry.type) }}</span>
                <span class="meter__bar"><span :style="{ width: `${(entry.count / maxAction) * 100}%` }" /></span>
                <span class="meter__value numeric">{{ entry.count }}</span>
                <span class="meter__users numeric" :title="`${entry.users} utilizatori`">{{ entry.users }} pers.</span>
              </div>
              <p v-if="!data.actions.length" class="muted">Nicio acțiune în interval.</p>
            </section>

            <section class="tile section">
              <div class="section__head">
                <h2 class="section__title">Cele mai folosite pagini</h2>
                <span class="muted">timp petrecut</span>
              </div>

              <div v-for="entry in data.pages" :key="entry.page" class="meter">
                <span class="meter__label">{{ pageLabel(entry.page) }}</span>
                <span class="meter__bar meter__bar--soft">
                  <span :style="{ width: `${((entry.minutes || entry.visits) / maxPage) * 100}%` }" />
                </span>
                <span class="meter__value numeric">{{ formatDuration(entry.minutes * 60) }}</span>
                <span class="meter__users numeric" :title="`${entry.visits} vizite`">{{ entry.visits }} viz.</span>
              </div>
              <p v-if="!data.pages.length" class="muted">
                Nicio vizită încă — se adună pe măsură ce utilizatorii navighează.
              </p>
            </section>
          </div>

          <div class="grid grid--three">
            <section class="tile section">
              <div class="section__head">
                <h2 class="section__title">Online acum</h2>
                <span class="muted numeric">{{ data.online.length }}</span>
              </div>

              <ul class="people">
                <li v-for="person in data.online" :key="person.id">
                  <button type="button" class="person" @click="openUser(person.id)">
                    <span class="person__avatar">
                      <AppAvatar :name="person.name" :hue="person.avatarHue" :size="26" />
                      <span class="person__dot" />
                    </span>
                    <span class="person__text">
                      <span class="person__name">{{ person.name }}</span>
                      <span class="person__meta">
                        pe {{ pageLabel(person.lastPage) }}
                        <template v-if="person.lastSeenAt"> · {{ formatRelativeTime(person.lastSeenAt) }}</template>
                      </span>
                    </span>
                  </button>
                </li>
                <li v-if="!data.online.length" class="muted">Nimeni în ultimele 5 minute.</li>
              </ul>
            </section>

            <section class="tile section">
              <div class="section__head">
                <h2 class="section__title">Cei mai activi</h2>
                <span class="muted">{{ data.days }} zile</span>
              </div>

              <ol class="people">
                <li v-for="(person, index) in data.leaders" :key="person.id">
                  <button type="button" class="person" @click="openUser(person.id)">
                    <span class="person__rank numeric">{{ index + 1 }}</span>
                    <AppAvatar :name="person.name" :hue="person.avatarHue" :size="26" />
                    <span class="person__text">
                      <span class="person__name">{{ person.name }}</span>
                      <span class="person__meta">
                        {{ person.actions }} acțiuni · {{ formatDuration(person.focusSeconds) }} focus
                      </span>
                    </span>
                  </button>
                </li>
                <li v-if="!data.leaders.length" class="muted">Nicio activitate în interval.</li>
              </ol>
            </section>

            <section class="tile section">
              <div class="section__head">
                <h2 class="section__title">Conturi noi</h2>
                <button type="button" class="btn btn--ghost" @click="setQuery({ tab: 'users' })">Toate</button>
              </div>

              <ul class="people">
                <li v-for="person in data.recentSignups" :key="person.id">
                  <button type="button" class="person" @click="openUser(person.id)">
                    <AppAvatar :name="person.name" :hue="person.avatarHue" :size="26" />
                    <span class="person__text">
                      <span class="person__name">{{ person.name }}</span>
                      <span class="person__meta">
                        {{ formatRelativeTime(person.createdAt) }}
                        · {{ person.onboarded ? 'ghid parcurs' : 'ghid neterminat' }}
                      </span>
                    </span>
                  </button>
                </li>
              </ul>
            </section>
          </div>

          <section class="tile section">
            <div class="section__head">
              <h2 class="section__title">Ultimele acțiuni</h2>
              <button type="button" class="btn btn--ghost" @click="setQuery({ tab: 'activity' })">
                Tot jurnalul
              </button>
            </div>
            <ul class="feed">
              <li v-for="entry in data.feed.slice(0, 10)" :key="entry.id" class="feed__item">
                <AppAvatar :name="entry.actor.name" :hue="entry.actor.avatarHue" :size="22" />
                <p class="feed__text">
                  <button type="button" class="feed__actor" @click="openUser(entry.actor.id)">
                    {{ entry.actor.name }}
                  </button>
                  {{ describeActivity(entry.type, entry.payload) }}
                  <span v-if="entry.project" class="feed__project">
                    <span class="dot" :style="{ background: `var(--color-${entry.project.color})` }" />
                    {{ entry.project.name }}
                  </span>
                </p>
                <span class="feed__time">{{ formatRelativeTime(entry.createdAt) }}</span>
              </li>
              <li v-if="!data.feed.length" class="muted">Jurnalul este gol.</li>
            </ul>
          </section>
        </template>
      </template>

      <!-- ===================== Utilizatori ===================== -->
      <template v-else-if="tab === 'users'">
        <div class="toolbar">
          <input
            v-model="admin.query.search"
            class="input toolbar__search"
            type="search"
            placeholder="Caută după nume sau email…"
            aria-label="Caută utilizatori"
          />

          <select v-model="admin.query.sort" class="input toolbar__sort" aria-label="Sortare">
            <option v-for="option in sorts" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </div>

        <div class="filters">
          <button
            v-for="option in filters"
            :key="option.value"
            type="button"
            class="chip"
            :class="{ 'chip--on': admin.query.filter === option.value }"
            @click="admin.query.filter = option.value"
          >
            {{ option.label }}
          </button>
          <span class="muted numeric filters__count">
            {{ admin.total }} {{ admin.total === 1 ? 'cont' : 'conturi' }}
          </span>
        </div>

        <div class="table-wrap tile">
          <table class="table">
            <thead>
              <tr>
                <th>Utilizator</th>
                <th>Stare</th>
                <th>Creat</th>
                <th class="table__num">Proiecte</th>
                <th class="table__num">Sarcini</th>
                <th class="table__num">Focus</th>
                <th>Face cel mai des</th>
                <th class="table__num">Sesiuni</th>
              </tr>
            </thead>
            <tbody :class="{ 'table__body--loading': admin.loadingUsers }">
              <tr
                v-for="user in admin.users"
                :key="user.id"
                class="table__row"
                tabindex="0"
                @click="openUser(user.id)"
                @keydown.enter="openUser(user.id)"
              >
                <td>
                  <div class="cell-user">
                    <AppAvatar :name="user.name" :hue="user.avatarHue" :size="28" />
                    <div class="cell-user__text">
                      <span class="cell-user__name">
                        {{ user.name }}
                        <span v-if="user.isAdmin" class="pill pill--admin">admin</span>
                      </span>
                      <span class="cell-user__email">{{ user.email }}</span>
                    </div>
                  </div>
                </td>
                <td>
                  <span class="status" :class="{ 'status--on': user.online }">
                    <span class="status__dot" />
                    <template v-if="user.online">online · {{ pageLabel(user.lastPage) }}</template>
                    <template v-else-if="user.lastSeenAt">{{ formatRelativeTime(user.lastSeenAt) }}</template>
                    <template v-else>niciodată</template>
                  </span>
                </td>
                <td class="muted">{{ formatRelativeTime(user.createdAt) }}</td>
                <td class="table__num numeric">{{ user.stats.projects }}</td>
                <td class="table__num numeric" :title="`${user.stats.tasksCreated} create, ${user.stats.tasksCompleted} finalizate`">
                  {{ user.stats.tasksCreated }} / {{ user.stats.tasksCompleted }}
                </td>
                <td class="table__num numeric">{{ formatDuration(user.stats.focusSeconds) }}</td>
                <td class="muted">{{ actionLabel(user.topAction) }}</td>
                <td class="table__num numeric">{{ user.stats.openSessions }}</td>
              </tr>

              <tr v-if="!admin.users.length && !admin.loadingUsers">
                <td colspan="8" class="table__empty">Niciun cont nu corespunde filtrelor.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="pages > 1" class="pager">
          <button type="button" class="btn btn--outline" :disabled="admin.query.page === 0" @click="goToPage(admin.query.page - 1)">
            ‹ Înapoi
          </button>
          <span class="muted numeric">Pagina {{ admin.query.page + 1 }} din {{ pages }}</span>
          <button
            type="button"
            class="btn btn--outline"
            :disabled="admin.query.page + 1 >= pages"
            @click="goToPage(admin.query.page + 1)"
          >
            Înainte ›
          </button>
        </div>
      </template>

      <!-- ===================== Activitate ===================== -->
      <template v-else>
        <section class="tile">
          <ul class="feed">
            <li v-for="entry in feed" :key="entry.id" class="feed__item">
              <AppAvatar :name="entry.actor.name" :hue="entry.actor.avatarHue" :size="24" />
              <p class="feed__text">
                <button type="button" class="feed__actor" @click="openUser(entry.actor.id)">
                  {{ entry.actor.name }}
                </button>
                {{ describeActivity(entry.type, entry.payload) }}
                <span v-if="entry.project" class="feed__project">
                  <span class="dot" :style="{ background: `var(--color-${entry.project.color})` }" />
                  {{ entry.project.name }}
                </span>
              </p>
              <span class="feed__time">{{ formatRelativeTime(entry.createdAt) }}</span>
            </li>
            <li v-if="!feed.length" class="muted">Jurnalul este gol.</li>
          </ul>
        </section>
      </template>
    </div>

    <AdminUserPanel v-if="selectedUser" @close="closeUser" />
  </AppShell>
</template>

<style scoped>
.drawer-toggle {
  display: none;
  margin-bottom: calc(var(--step) * 2);
}

.head-actions {
  display: flex;
  align-items: center;
  gap: var(--step);
}

.live {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--ok);
  font-weight: 500;
}

.live__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ok);
  box-shadow: 0 0 0 0 var(--ok);
  animation: pulse 2s var(--ease) infinite;
}

@keyframes pulse {
  0% {
    box-shadow: 0 0 0 0 color-mix(in srgb, var(--ok) 60%, transparent);
  }
  70% {
    box-shadow: 0 0 0 7px transparent;
  }
  100% {
    box-shadow: 0 0 0 0 transparent;
  }
}

.tabs {
  display: flex;
  gap: 2px;
  margin-bottom: calc(var(--step) * 2.5);
  border-bottom: 1px solid var(--border);
}

.tabs__item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border-bottom: 2px solid transparent;
  color: var(--text-soft);
  font-size: 13px;
  font-weight: 500;
}

.tabs__item:hover {
  color: var(--text);
}

.tabs__item--active {
  color: var(--text);
  border-bottom-color: var(--accent);
}

.tabs__count {
  padding: 0 6px;
  border-radius: 999px;
  background: var(--surface-soft);
  color: var(--text-faint);
  font-size: 11px;
}

.mini {
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: calc(var(--step) * 1.5) 0 calc(var(--step) * 2);
}

.mini li {
  padding: 4px 10px;
  background: var(--surface-soft);
  border: 1px solid var(--border);
  border-radius: 999px;
  color: var(--text-soft);
  font-size: 12px;
}

.mini strong {
  color: var(--text);
  font-weight: 600;
}

.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: calc(var(--step) * 1.5);
}

.grid--charts {
  margin-top: 0;
}

.grid--three {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.grid > .section,
.section.tile {
  margin-top: calc(var(--step) * 1.5);
}

.meter {
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 4px 0;
  font-size: 13px;
}

.meter__label {
  width: 150px;
  flex-shrink: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-soft);
}

.meter__bar {
  flex: 1;
  height: 6px;
  border-radius: 999px;
  background: var(--surface-soft);
  overflow: hidden;
}

.meter__bar span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--accent);
  transition: width 0.3s var(--ease);
}

.meter__bar--soft span {
  background: var(--color-sky);
}

.meter__value {
  width: 52px;
  text-align: right;
  font-weight: 500;
}

.meter__users {
  width: 56px;
  color: var(--text-faint);
  font-size: 11px;
  text-align: right;
}

.people {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.person {
  width: 100%;
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 5px 6px;
  border-radius: var(--radius-sm);
  text-align: left;
}

.person:hover {
  background: var(--surface-hover);
}

.person__avatar {
  position: relative;
  display: inline-flex;
}

.person__dot {
  position: absolute;
  right: -1px;
  bottom: -1px;
  width: 9px;
  height: 9px;
  border: 2px solid var(--surface);
  border-radius: 50%;
  background: var(--ok);
}

.person__rank {
  width: 16px;
  color: var(--text-faint);
  font-size: 12px;
  text-align: center;
}

.person__text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}

.person__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 500;
}

.person__meta {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-faint);
  font-size: 11px;
}

.feed {
  list-style: none;
  display: flex;
  flex-direction: column;
}

.feed__item {
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 7px 0;
  border-top: 1px solid var(--border);
}

.feed__item:first-child {
  border-top: none;
}

.feed__text {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: var(--text-soft);
}

.feed__actor {
  color: var(--text);
  font-weight: 500;
}

.feed__actor:hover {
  text-decoration: underline;
}

.feed__project {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 4px;
  color: var(--text-faint);
  font-size: 12px;
}

.feed__time {
  flex-shrink: 0;
  color: var(--text-faint);
  font-size: 12px;
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.pill--admin {
  background: var(--accent);
  color: var(--accent-contrast);
}

/* --- Utilizatori --- */
.toolbar {
  display: flex;
  gap: var(--step);
}

.toolbar__search {
  flex: 1;
}

.toolbar__sort {
  width: 230px;
}

.filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin: calc(var(--step) * 1.5) 0;
}

.filters__count {
  margin-left: auto;
  font-size: 12px;
}

.chip {
  padding: 4px 11px;
  border: 1px solid var(--border);
  border-radius: 999px;
  color: var(--text-soft);
  font-size: 12px;
  font-weight: 500;
  transition: all 0.18s var(--ease);
}

.chip:hover {
  border-color: var(--border-strong);
  color: var(--text);
}

.chip--on {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-contrast);
}

.chip--on:hover {
  color: var(--accent-contrast);
}

.table-wrap {
  padding: 0;
  overflow-x: auto;
}

.table {
  width: 100%;
  min-width: 860px;
  border-collapse: collapse;
  font-size: 13px;
}

.table th {
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
  color: var(--text-faint);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-align: left;
  text-transform: uppercase;
  white-space: nowrap;
}

.table td {
  padding: 9px 12px;
  border-bottom: 1px solid var(--border);
  white-space: nowrap;
}

.table tbody tr:last-child td {
  border-bottom: none;
}

.table__num {
  text-align: right;
}

.table__row {
  cursor: pointer;
  transition: background-color 0.18s var(--ease);
}

.table__row:hover,
.table__row:focus-visible {
  background: var(--surface-hover);
  outline: none;
}

.table__body--loading {
  opacity: 0.55;
}

.table__empty {
  padding: calc(var(--step) * 4) !important;
  color: var(--text-faint);
  text-align: center;
}

.cell-user {
  display: flex;
  align-items: center;
  gap: var(--step);
}

.cell-user__text {
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}

.cell-user__name {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 500;
}

.cell-user__email {
  color: var(--text-faint);
  font-size: 12px;
}

.status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-faint);
  font-size: 12px;
}

.status__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--border-strong);
}

.status--on {
  color: var(--ok);
  font-weight: 500;
}

.status--on .status__dot {
  background: var(--ok);
}

.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: calc(var(--step) * 2);
  margin-top: calc(var(--step) * 2);
  font-size: 13px;
}

@media (max-width: 1100px) {
  .grid--three {
    grid-template-columns: 1fr 1fr;
  }
}

@media (max-width: 900px) {
  .drawer-toggle {
    display: inline-flex;
  }

  .grid,
  .grid--three {
    grid-template-columns: 1fr;
  }

  .toolbar {
    flex-direction: column;
  }

  .toolbar__sort {
    width: 100%;
  }

  .meter__label {
    width: 110px;
  }
}
</style>
