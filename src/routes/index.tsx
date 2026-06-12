import { createFileRoute } from '@tanstack/start'

export const Route = createFileRoute('/')({
  component: Index,
})

function Index() {
  return (
    <div>
      <h1>网站首页</h1>
    </div>
  )
}