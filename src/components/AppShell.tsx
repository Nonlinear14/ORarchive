import { Outlet } from 'react-router'
import { QuotaDialog } from './QuotaDialog'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import './AppShell.css'

export function AppShell() {
  return (
    <div className="app">
      <Topbar />
      <div className="app-body">
        <Sidebar />
        <div className="main">
          <main className="stage">
            <Outlet />
          </main>
        </div>
      </div>
      <QuotaDialog />
    </div>
  )
}
