import { initializeLanguage, tr } from './i18n'
import { createRoot } from 'react-dom/client'
import App from './App'
import { initialProject } from './library'
import './style.css'
import './map-options.css'

initializeLanguage()
const root = createRoot(document.getElementById('root')!)
initialProject()
  .then((initial) => root.render(<App initial={initial} />))
  .catch(() =>
    root.render(
      <main className="start-error">
        <h1>{tr('未能读取本机项目', 'Couldn’t open your local projects')}</h1>
        <p>
          {tr(
            '请检查浏览器存储权限，或尝试重新打开原始备份。',
            'Check your browser’s storage permissions or reopen the original backup.'
          )}
        </p>
        <button className="primary" onClick={() => location.reload()}>
          {tr('重新加载', 'Reload')}
        </button>
      </main>
    )
  )
