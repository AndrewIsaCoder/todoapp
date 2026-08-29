import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from '@/lib/api'
import type { ActivityEntry, Member, Project, ProjectColor, Role } from '@/types'

export const useProjectsStore = defineStore('projects', () => {
  const items = ref<Project[]>([])
  const members = ref<Member[]>([])
  const activity = ref<ActivityEntry[]>([])
  const currentId = ref<string | null>(null)
  const loading = ref(false)
  const loaded = ref(false)

  const current = computed(() => items.value.find((project) => project.id === currentId.value) ?? null)
  const active = computed(() => items.value.filter((project) => !project.archived))
  const archived = computed(() => items.value.filter((project) => project.archived))
  const canEdit = computed(() => current.value?.role === 'owner' || current.value?.role === 'editor')
  const isOwner = computed(() => current.value?.role === 'owner')

  async function fetchAll() {
    loading.value = true
    try {
      const data = await api.get<{ projects: Project[] }>('/api/projects')
      items.value = data.projects
      loaded.value = true
    } finally {
      loading.value = false
    }
  }

  /** Deschide un proiect: îl aduce împreună cu membrii lui. */
  async function open(projectId: string) {
    currentId.value = projectId
    const data = await api.get<{ project: Project; members: Member[] }>(
      `/api/projects/${projectId}`
    )

    upsert(data.project)
    members.value = data.members
    return data.project
  }

  function upsert(project: Project) {
    const index = items.value.findIndex((item) => item.id === project.id)
    if (index === -1) items.value.push(project)
    else items.value[index] = { ...items.value[index], ...project }
  }

  /** Ține contoarele din listă și din bara laterală la zi cu sarcinile încărcate. */
  function syncCounts(projectId: string, counts: { taskCount: number; openTaskCount: number }) {
    const project = items.value.find((item) => item.id === projectId)
    if (!project) return

    project.taskCount = counts.taskCount
    project.openTaskCount = counts.openTaskCount
  }

  function drop(projectId: string) {
    items.value = items.value.filter((project) => project.id !== projectId)
    if (currentId.value === projectId) currentId.value = null
  }

  async function create(payload: { name: string; color?: ProjectColor }) {
    const data = await api.post<{ project: Project }>('/api/projects', payload)
    items.value.push(data.project)
    return data.project
  }

  async function update(projectId: string, changes: Partial<Pick<Project, 'name' | 'color'>> & { archived?: boolean }) {
    const previous = items.value.find((project) => project.id === projectId)
    if (previous) upsert({ ...previous, ...changes } as Project)

    try {
      const data = await api.patch<{ project: Project }>(`/api/projects/${projectId}`, changes)
      upsert(data.project)
    } catch (error) {
      if (previous) upsert(previous)
      throw error
    }
  }

  async function remove(projectId: string) {
    await api.delete(`/api/projects/${projectId}`)
    drop(projectId)
  }

  /* --- Membri --- */
  async function addMember(projectId: string, email: string, role: Role = 'editor') {
    const data = await api.post<{ members: Member[] }>(`/api/projects/${projectId}/members`, {
      email,
      role
    })
    members.value = data.members
  }

  async function changeMemberRole(projectId: string, memberId: string, role: Role) {
    const data = await api.patch<{ members: Member[] }>(
      `/api/projects/${projectId}/members/${memberId}`,
      { role }
    )
    members.value = data.members
  }

  async function removeMember(projectId: string, memberId: string) {
    const data = await api.delete<{ members: Member[] }>(
      `/api/projects/${projectId}/members/${memberId}`
    )
    members.value = data.members
  }

  /* --- Jurnal --- */
  async function fetchActivity(projectId: string) {
    const data = await api.get<{ activity: ActivityEntry[] }>(
      `/api/projects/${projectId}/activity`
    )
    activity.value = data.activity
  }

  return {
    items,
    members,
    activity,
    currentId,
    loading,
    loaded,
    current,
    active,
    archived,
    canEdit,
    isOwner,
    fetchAll,
    open,
    upsert,
    syncCounts,
    drop,
    create,
    update,
    remove,
    addMember,
    changeMemberRole,
    removeMember,
    fetchActivity
  }
})
