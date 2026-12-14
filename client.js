window.__ModuleLoader__.load({
  id: 'dsh-dotnet-agent-skills',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const PACKAGE_NAME = 'dsh-dotnet-agent-skills'
    const STATUS_URL = '/api/dsh-dotnet-agent-skills/status'
    const RETRY_URL = '/api/dsh-dotnet-agent-skills/retry'
    const UPDATE_URL = '/api/dsh-dotnet-agent-skills/update'

    const EN = {
      title: 'Skill groups',
      subtitle: 'Pinned .NET skills from dotnet/skills. Each enabled group adds its skills to new sessions.',
      state: 'Download',
      ready: 'ready',
      downloading: 'downloading',
      failed: 'failed',
      idle: 'idle',
      groups: 'Groups',
      groupsOn: 'on',
      none: 'No group is enabled. Turn one on below.',
      pin: 'Pinned commit',
      cache: 'Cache',
      files: 'files',
      notDownloaded: 'not downloaded yet',
      retry: 'Retry download',
      retrying: 'Retrying…',
      update: 'Check for updates',
      updating: 'Checking…',
      source: 'Source',
      bundled: 'bundled pin',
      manifest: 'manifest',
      loading: 'Reading status…',
      unreachable: 'Cannot read the status endpoint.',
      hint: 'The switches below add or remove a group’s skills. Prefer switching between sessions.',
    }

    const ZH = {
      title: '技能分组',
      subtitle: '按钉住的提交从 dotnet/skills 下载的 .NET 技能；每个启用的分组会把技能加入新会话。',
      state: '下载',
      ready: '就绪',
      downloading: '下载中',
      failed: '失败',
      idle: '未开始',
      groups: '分组',
      groupsOn: '已启用',
      none: '没有启用任何分组，可在下方打开。',
      pin: '钉住的提交',
      cache: '缓存',
      files: '个文件',
      notDownloaded: '尚未下载',
      retry: '重试下载',
      retrying: '正在重试…',
      update: '检查上游更新',
      updating: '检查中…',
      source: '来源',
      bundled: '随包钉住',
      manifest: '清单',
      loading: '正在读取状态…',
      unreachable: '无法读取状态接口。',
      hint: '下方开关用于添加或移除分组技能，建议跨会话切换。',
    }

    function translateFactory(locale) {
      if (locale && typeof locale.register === 'function' && typeof locale.bind === 'function') {
        try {
          locale.register('dotnetSkills', 'en', EN)
          locale.register('dotnetSkills', 'zh', ZH)
          const bound = locale.bind('dotnetSkills')
          return (key) => {
            const value = bound(key)
            return typeof value === 'string' && value !== key ? value : (EN[key] ?? key)
          }
        } catch {
          // Fall through to English when the locale surface rejects the dictionary.
        }
      }
      return (key) => EN[key] ?? key
    }

    function formatBytes(bytes) {
      if (typeof bytes !== 'number') return ''
      if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
      if (bytes >= 1024) return `${Math.round(bytes / 1024)} kB`
      return `${bytes} B`
    }

    function stateColor(state) {
      if (state === 'ready') return 'var(--dsw-alias-state-success-primary)'
      if (state === 'failed') return 'var(--dsw-alias-state-error-primary)'
      if (state === 'downloading') return 'var(--dsw-alias-state-warn-primary)'
      return 'var(--dsw-alias-state-idle-primary)'
    }

    function useStatus() {
      const [snapshot, setSnapshot] = React.useState({ phase: 'loading', data: null, error: null })
      React.useEffect(() => {
        let cancelled = false
        let timer = 0
        async function load() {
          try {
            const response = await fetch(STATUS_URL, { credentials: 'same-origin', cache: 'no-store' })
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            const data = await response.json()
            if (!cancelled) setSnapshot({ phase: 'ready', data, error: null })
          } catch (error) {
            if (!cancelled) {
              setSnapshot((current) => ({
                phase: current.data ? 'ready' : 'error',
                data: current.data,
                error: error instanceof Error ? error.message : String(error),
              }))
            }
          } finally {
            if (!cancelled) timer = setTimeout(load, 5000)
          }
        }
        load()
        return () => {
          cancelled = true
          if (timer) clearTimeout(timer)
        }
      }, [])
      return snapshot
    }

    function StatusBody(props) {
      const t = props.t
      const snapshot = useStatus()
      const [retrying, setRetrying] = React.useState(false)
      const [updating, setUpdating] = React.useState(false)
      const data = snapshot.data
      const install = data?.install ?? null
      const state = install?.state ?? (data ? 'idle' : 'loading')

      async function retry() {
        setRetrying(true)
        try {
          await fetch(RETRY_URL, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json', 'x-dsh-dotnet-agent-skills': '1' },
            body: '{}',
          })
        } catch {
          // The next poll picks up whatever happened.
        } finally {
          setTimeout(() => setRetrying(false), 1500)
        }
      }

      async function update() {
        setUpdating(true)
        try {
          await fetch(UPDATE_URL, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json', 'x-dsh-dotnet-agent-skills': '1' },
            body: '{}',
          })
        } catch {
          // The next poll picks up whatever happened.
        } finally {
          setTimeout(() => setUpdating(false), 1500)
        }
      }

      if (snapshot.phase === 'loading') {
        return h('div', { style: { color: 'var(--dsw-alias-label-secondary)' } }, t('loading'))
      }
      if (!data) {
        return h(
          'div',
          { style: { color: 'var(--dsw-alias-state-error-primary)' } },
          `${t('unreachable')} ${snapshot.error ?? ''}`.trim(),
        )
      }

      const groups = Array.isArray(data.groups) ? data.groups : []
      const enabled = groups.filter((group) => group.enabled)
      const totalSkills = enabled.reduce((sum, group) => sum + (group.count ?? 0), 0)

      return h(
        'div',
        { style: { display: 'grid', gap: 10 } },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
          h('span', { style: { color: 'var(--dsw-alias-label-secondary)', fontSize: 12 } }, `${t('state')}:`),
          h(
            'span',
            {
              style: {
                color: stateColor(state),
                border: '1px solid var(--dsw-alias-border-l1)',
                borderRadius: 999,
                padding: '1px 8px',
                fontSize: 12,
              },
            },
            t(state),
          ),
          install?.error
            ? h(
                'span',
                { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 12 } },
                install.error,
              )
            : null,
        ),
        h(
          'div',
          { style: { display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } },
          h('span', null, `${t('pin')}: `, h('code', null, String(data.pin?.commit ?? '').slice(0, 12))),
          h('span', null, `${data.pin?.files ?? '?'} ${t('files')} · ${formatBytes(data.pin?.bytes)}`),
          h(
            'span',
            null,
            `${t('source')}: ${install?.origin === 'manifest' ? t('manifest') : install?.origin === 'external' ? 'external' : t('bundled')}`,
          ),
          h(
            'span',
            { style: { wordBreak: 'break-all' } },
            `${t('cache')}: `,
            h('code', null, install?.directory ?? t('notDownloaded')),
          ),
        ),
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
          h('span', { style: { color: 'var(--dsw-alias-label-secondary)', fontSize: 12 } }, `${t('groups')}:`),
          enabled.length === 0
            ? h('span', { style: { fontSize: 12 } }, t('none'))
            : h(
                'span',
                { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
                enabled.map((group) =>
                  h(
                    'span',
                    {
                      key: group.id,
                      style: {
                        border: '1px solid var(--dsw-alias-border-l1)',
                        borderRadius: 999,
                        padding: '1px 8px',
                        fontSize: 12,
                        background: 'var(--dsw-alias-bg-layer-2)',
                      },
                    },
                    `${group.id} · ${group.count}`,
                  ),
                ),
              ),
          enabled.length > 0
            ? h(
                'span',
                { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } },
                `${totalSkills} ${t('groupsOn')}`,
              )
            : null,
        ),
        h(
          'div',
          { style: { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' } },
          h(
            'button',
            {
              type: 'button',
              onClick: retry,
              disabled: retrying,
              style: {
                border: '1px solid var(--dsw-alias-border-l2)',
                background: 'var(--dsw-alias-bg-layer-1)',
                color: 'var(--dsw-alias-label-primary)',
                borderRadius: 6,
                padding: '4px 10px',
                cursor: retrying ? 'default' : 'pointer',
                fontSize: 12,
              },
            },
            retrying ? t('retrying') : t('retry'),
          ),
          h(
            'button',
            {
              type: 'button',
              onClick: update,
              disabled: updating,
              style: {
                border: '1px solid var(--dsw-alias-border-l2)',
                background: 'var(--dsw-alias-bg-layer-1)',
                color: 'var(--dsw-alias-label-primary)',
                borderRadius: 6,
                padding: '4px 10px',
                cursor: updating ? 'default' : 'pointer',
                fontSize: 12,
              },
            },
            updating ? t('updating') : t('update'),
          ),
          h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, t('hint')),
        ),
      )
    }

    function Panel(props) {
      return h(
        'div',
        {
          style: {
            display: 'grid',
            gap: 10,
          },
        },
        h('div', { style: { display: 'grid', gap: 4 } },
          h('div', { style: { fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } }, props.t('title')),
          h('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, props.t('subtitle')),
        ),
        h(StatusBody, props),
      )
    }

    // The Plugins page builds `{ kind: 'bundle', pkg: { name, ... } }` for a
    // bundle's own page and `{ kind: 'row', ... }` for a row's page. The panel
    // belongs on the bundle page only; the row pages already carry switches.
    function isOurBundle(subject) {
      return subject?.kind === 'bundle' && subject?.pkg?.name === PACKAGE_NAME
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        // `get` may be absent or reject an undeclared service; the panel works
        // in English either way, so never let the lookup break activation.
        let locale
        try {
          locale = typeof ctx.get === 'function' ? ctx.get('locale') : undefined
        } catch {
          locale = undefined
        }
        const t = translateFactory(locale)

        ctx.slots.inject('plugins.detail.section', () =>
          ctx.slots.register({ name: 'plugins.detail.section', id: 'dotnet-agent-skills', order: 20 }, (props) => {
            if (!isOurBundle(props.subject)) return null
            return h(Panel, { ...props, t })
          }),
        )
      },
    }
  },
})
