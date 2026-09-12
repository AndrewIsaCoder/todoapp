import { defineStore } from 'pinia'
import { reactive, ref } from 'vue'
import { api } from '@/lib/api'
import type { AdminOverview, AdminUser, AdminUserDetail } from '@/types'

export type UserSort = 'newest' | 'oldest' | 'active' | 'actions' | 'focus' | 'name'
export type UserFilter = 'all' | 'online' | 'new' | 'inactive' | 'admins'

const PAGE_SIZE = 25

/** Datele panoului de administrare. Se încarcă doar pentru conturile cu drept de admin. */
export const useAdminStore = defineStore('admin', () => {
  const overview = ref<AdminOverview | null>(null)
  const range = ref(30)
  const loadingOverview = ref(false)

  const users = ref<AdminUser[]>([])
  const total = ref(0)
  const loadingUsers = ref(false)
  const query = reactive({
    search: '',
    sort: 'newest' as UserSort,
    filter: 'all' as UserFilter,
    page: 0
  })

  const detail = ref<AdminUserDetail | null>(null)
  const loadingDetail = ref(false)

  async function fetchOverview() {
    loadingOverview.value = true
    try {
      overview.value = await api.get<AdminOverview>(`/api/admin/overview?days=${range.value}`)
    } finally {
      loadingOverview.value = false
    }
  }

  async function fetchUsers() {
    loadingUsers.value = true
    try {
      const params = new URLSearchParams({
        search: query.search.trim(),
        sort: query.sort,
        filter: query.filter,
        limit: String(PAGE_SIZE),
        offset: String(query.page * PAGE_SIZE)
      })
      const data = await api.get<{ users: AdminUser[]; total: number }>(`/api/admin/users?${params}`)
      users.value = data.users
      total.value = data.total
    } finally {
      loadingUsers.value = false
    }
  }

  async function openUser(userId: string) {
    loadingDetail.value = true
    try {
      detail.value = await api.get<AdminUserDetail>(`/api/admin/users/${userId}`)
    } finally {
      loadingDetail.value = false
    }
  }

  function closeUser() {
    detail.value = null
  }

  /** Aplică detaliile noi și în rândul din listă, ca tabelul să nu rămână în urmă. */
  function applyDetail(next: AdminUserDetail) {
    detail.value = next
    const index = users.value.findIndex((user) => user.id === next.user.id)
    if (index !== -1) users.value[index] = { ...users.value[index], ...next.user }
  }

  async function setAdmin(userId: string, isAdmin: boolean) {
    applyDetail(await api.patch<AdminUserDetail>(`/api/admin/users/${userId}`, { isAdmin }))
  }

  async function revokeSessions(userId: string) {
    const data = await api.delete<AdminUserDetail & { revoked: number }>(`/api/admin/users/${userId}/sessions`)
    applyDetail(data)
    return data.revoked
  }

  return {
    overview,
    range,
    loadingOverview,
    users,
    total,
    loadingUsers,
    query,
    pageSize: PAGE_SIZE,
    detail,
    loadingDetail,
    fetchOverview,
    fetchUsers,
    openUser,
    closeUser,
    setAdmin,
    revokeSessions
  }
})
