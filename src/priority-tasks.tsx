import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Group, Paper, Stack, Text, Title } from '@mantine/core'
import { comparePriority, priorityCards, type PriorityCard } from './lib/priority'
import type { ContentCard, Project, createWorkspaceStub } from './lib/stubs/workspace'

type Workspace = ReturnType<typeof createWorkspaceStub>
type Task = PriorityCard & { project: Project }

function useToday() {
  const [today, setToday] = useState(() => new Date().toLocaleDateString('sv-SE'))
  useEffect(() => {
    const timer = window.setInterval(() => setToday(new Date().toLocaleDateString('sv-SE')), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return today
}

export function PriorityPanel({ tasks, onOpen, showProject = false }: { tasks: Task[]; onOpen: (task: Task) => void; showProject?: boolean }) {
  return <Paper withBorder p="md" component="section" aria-label="Требует внимания">
    <Stack gap="xs">
      <Title order={3} size="h4">Требует внимания</Title>
      {!tasks.length && <Text size="sm" c="dimmed">Срочных задач и материалов на проверке нет</Text>}
      {tasks.slice(0, 5).map(task => {
        const platform = task.project.platforms.find(item => item.id === task.card.platformId)
        const date = task.date ? new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long' }).format(new Date(task.date + 'T12:00:00')) : ''
        return <Group key={task.project.id + ':' + task.card.id} gap="xs" wrap="wrap">
          <Badge color="blue" variant="light" tt="none">{task.reason}</Badge>
          {task.reason !== 'На проверке' && <Text size="xs" c="dimmed">{task.card.status}</Text>}
          <Button className="plan-title" variant="subtle" size="compact-sm" aria-label={"Открыть задачу: " + task.card.title} onClick={() => onOpen(task)}>{task.card.title}</Button>
          <Text size="xs" c="dimmed">{[showProject ? task.project.name : '', platform?.name, date].filter(Boolean).join(' · ')}</Text>
          {task.card.nextStep && <Text size="sm">Следующий шаг: {task.card.nextStep}</Text>}
        </Group>
      })}
      {tasks.length > 5 && <Text size="xs" c="dimmed">Ещё задач: {tasks.length - 5}. Откройте полный список в плане или обзоре.</Text>}
    </Stack>
  </Paper>
}

export function ProjectPriorities({ project, cards, onOpen }: { project: Project; cards: ContentCard[]; onOpen: (card: ContentCard) => void }) {
  const today = useToday()
  const tasks = priorityCards(cards, today).map(task => ({ ...task, project }))
  return <PriorityPanel tasks={tasks} onOpen={task => onOpen(task.card)} />
}

export function DashboardPriorities({ projects, workspace, onOpen }: { projects: Project[]; workspace: Workspace; onOpen: (project: Project, cardId: string) => void }) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const today = useToday()
  useEffect(() => {
    let active = true
    void Promise.all(projects.map(async project => priorityCards(await workspace.listUnfinished(project.id), today).map(task => ({ ...task, project }))))
      .then(groups => {
        if (active) { setTasks(groups.flat().sort(comparePriority)); setState('ready') }
      }, () => { if (active) setState('error') })
    return () => { active = false }
  }, [projects, workspace, attempt, today])
  if (state === 'loading') return <Text role="status">Загружаем приоритетные задачи…</Text>
  if (state === 'error') return <Alert color="red" role="alert">Не удалось загрузить приоритетные задачи. <Button variant="subtle" onClick={() => { setState('loading'); setAttempt(current => current + 1) }}>Повторить попытку</Button></Alert>
  return <PriorityPanel tasks={tasks} showProject onOpen={task => onOpen(task.project, task.card.id)} />
}
