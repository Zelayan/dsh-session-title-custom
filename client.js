window.__ModuleLoader__.load({
  id: '@local/dsh-session-title-custom',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const controlStyle = {
      width: '100%',
      boxSizing: 'border-box',
      height: '32px',
      padding: '6px 10px',
      borderRadius: '8px',
      border: '1px solid var(--dsw-alias-border-secondary, #d0d5dd)',
      background: 'var(--dsw-alias-bg-base, #fff)',
      color: 'inherit',
      fontFamily: 'inherit',
      fontSize: '13px',
    }

    /** 与 dsh 表单一致的下拉框：去掉系统箭头，换成主题色 chevron。 */
    const selectStyle = {
      ...controlStyle,
      paddingRight: '30px',
      appearance: 'none',
      WebkitAppearance: 'none',
      backgroundImage: 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'12\' height=\'12\' viewBox=\'0 0 12 12\'%3E%3Cpath d=\'M3 4.5l3 3 3-3\' fill=\'none\' stroke=\'%23888\' stroke-width=\'1.5\' stroke-linecap=\'round\' stroke-linejoin=\'round\'/%3E%3C/svg%3E")',
      backgroundRepeat: 'no-repeat',
      backgroundPosition: 'right 10px center',
      backgroundSize: '12px',
      cursor: 'pointer',
    }

    const textAreaStyle = {
      ...controlStyle,
      height: 'auto',
      padding: '8px 10px',
      resize: 'vertical',
    }

    /**
     * 从 Host 的模型目录读取 provider 分组；不可用时退回文本输入。
     *
     * @param {object | undefined} ctx - 客户端 Context。
     * @returns {{status: string, groups: readonly object[], error: string}} 状态。
     */
    function useModelCatalog(ctx) {
      const [catalog, setCatalog] = React.useState({ status: 'loading', groups: [], error: '' })
      React.useEffect(() => {
        let cancelled = false
        const load = async () => {
          try {
            if (!ctx || !ctx.remote || !ctx.remote.session || typeof ctx.remote.session.modelCatalog !== 'function') {
              if (!cancelled) setCatalog({ status: 'unavailable', groups: [], error: '' })
              return
            }
            const response = await ctx.remote.session.modelCatalog()
            if (cancelled) return
            if (response && response.ok && response.value && Array.isArray(response.value.groups)) {
              setCatalog({ status: 'ready', groups: response.value.groups, error: '' })
            } else {
              const message = response && response.error
                ? String(response.error.message || response.error.code || response.error)
                : '模型目录不可用'
              setCatalog({ status: 'error', groups: [], error: message })
            }
          } catch (error) {
            if (!cancelled) {
              setCatalog({ status: 'error', groups: [], error: String(error && error.message ? error.message : error) })
            }
          }
        }
        void load()
        return () => { cancelled = true }
      }, [ctx])
      return catalog
    }

    /**
     * 可搜索的下拉选择器：模型太多时用关键词过滤，避免原生 select 里翻几十项。
     *
     * @param {{options: readonly {value: string, label: string}[], value: string, onChange: (value: string) => void, placeholder: string, disabled?: boolean}} props
     *   选择器属性。
     * @returns {object} React 元素。
     */
    function SearchSelect(props) {
      const { options, value, onChange, placeholder, disabled } = props
      const [open, setOpen] = React.useState(false)
      const [query, setQuery] = React.useState('')
      const [menuStyle, setMenuStyle] = React.useState(null)
      const rootRef = React.useRef(null)

      const placeMenu = React.useCallback(() => {
        const rect = rootRef.current?.getBoundingClientRect()
        if (!rect) return
        const margin = 6
        const spaceBelow = window.innerHeight - rect.bottom - margin
        const spaceAbove = rect.top - margin
        const openUp = spaceBelow < 280 && spaceAbove > spaceBelow
        const height = Math.max(120, Math.min(280, openUp ? spaceAbove : spaceBelow))
        setMenuStyle(openUp
          ? {
              position: 'fixed', left: rect.left, width: rect.width,
              bottom: window.innerHeight - rect.top + 4, maxHeight: height, zIndex: 1000,
            }
          : {
              position: 'fixed', left: rect.left, width: rect.width,
              top: rect.bottom + 4, maxHeight: height, zIndex: 1000,
            })
      }, [])

      React.useEffect(() => {
        if (!open) return undefined
        const close = event => {
          if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false)
        }
        const closeOnScroll = event => {
          if (rootRef.current && rootRef.current.contains(event.target)) return
          setOpen(false)
        }
        document.addEventListener('mousedown', close)
        window.addEventListener('resize', placeMenu)
        window.addEventListener('scroll', closeOnScroll, true)
        return () => {
          document.removeEventListener('mousedown', close)
          window.removeEventListener('resize', placeMenu)
          window.removeEventListener('scroll', closeOnScroll, true)
        }
      }, [open, placeMenu])

      const toggle = () => {
        if (disabled) return
        if (open) { setOpen(false); return }
        setQuery('')
        placeMenu()
        setOpen(true)
      }
      const selected = options.find(option => option.value === value)
      const filtered = options.filter(option => option.label.toLowerCase().includes(query.trim().toLowerCase()))
      return h('div', { ref: rootRef, style: { position: 'relative' } },
        h('button', {
          type: 'button',
          disabled,
          onClick: toggle,
          style: {
            ...selectStyle,
            textAlign: 'left',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          },
        }, selected ? selected.label : placeholder),
        open && !disabled && menuStyle
          ? h('div', {
              style: {
                ...menuStyle,
                overflowY: 'auto',
                boxSizing: 'border-box',
                background: 'var(--dsw-alias-bg-base, #fff)',
                border: '1px solid var(--dsw-alias-border-secondary, #d0d5dd)',
                borderRadius: '8px',
                boxShadow: '0 6px 20px rgba(0, 0, 0, 0.12)',
                padding: '6px',
              },
            },
            h('input', {
              autoFocus: true,
              value: query,
              onChange: event => setQuery(event.target.value),
              placeholder: '搜索模型…',
              style: { ...controlStyle, marginBottom: '6px' },
            }),
            filtered.length === 0
              ? h('div', { style: { padding: '8px', opacity: 0.6 } }, '没有匹配的模型')
              : filtered.map(option => h('button', {
                  key: option.value,
                  type: 'button',
                  onClick: () => { onChange(option.value); setOpen(false); setQuery('') },
                  style: {
                    display: 'block',
                    width: '100%',
                    textAlign: 'left',
                    padding: '6px 8px',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    background: option.value === value ? 'var(--dsw-alias-bg-selected, #eef2ff)' : 'transparent',
                    color: 'inherit',
                    fontFamily: 'inherit',
                    fontSize: '13px',
                  },
                }, option.label)))
          : null,
      )
    }

    /** 表单正文：插件行配置页与设置页共用。 */
    function ConfigFields(props) {
      const { state, mutate, ctx } = props
      const catalog = useModelCatalog(ctx)
      const [draft, setDraft] = React.useState(null)
      const [message, setMessage] = React.useState('')
      const [saving, setSaving] = React.useState(false)

      React.useEffect(() => {
        if (state && state.status === 'ready' && state.value) {
          setDraft({ ...state.value })
        }
      }, [state && state.revision])

      if (!state || state.status !== 'ready' || !state.value) {
        return h('div', { style: { padding: '12px', opacity: 0.7 } }, '配置加载中…')
      }

      const value = draft || state.value
      const disabled = !state.writable || saving
      const update = (key, next) => setDraft({ ...value, [key]: next })
      const groups = catalog.groups || []
      const currentGroup = groups.find(group => group.id === (value.provider || ''))
      const providerOptions = groups.map(group => ({
        value: group.id,
        label: group.name ? `${group.name} (${group.id})` : group.id,
      }))
      if (value.provider && !providerOptions.some(option => option.value === value.provider)) {
        providerOptions.unshift({ value: value.provider, label: `${value.provider}（当前）` })
      }
      const modelOptions = currentGroup ? currentGroup.models : []
      const hasCatalog = catalog.status === 'ready' && groups.length > 0

      const selectProvider = next => {
        if (next === '') {
          setDraft({ ...value, provider: '', model: '' })
          return
        }
        const group = groups.find(item => item.id === next)
        const models = group ? group.models : []
        const keep = value.model && models.some(model => model.id === value.model)
          ? value.model
          : (models[0] ? models[0].id : '')
        setDraft({ ...value, provider: next, model: keep })
      }

      const save = async () => {
        setSaving(true)
        setMessage('')
        try {
          const ok = await mutate([
            { op: 'set', path: ['systemPrompt'], value: String(value.systemPrompt || '') },
            { op: 'set', path: ['automatic'], value: String(value.automatic || 'all-prompts') },
            { op: 'set', path: ['provider'], value: String(value.provider || '') },
            { op: 'set', path: ['model'], value: String(value.model || '') },
            { op: 'set', path: ['maxInputBytes'], value: Number(value.maxInputBytes || 4096) },
            { op: 'set', path: ['maxOutputTokens'], value: Number(value.maxOutputTokens || 4096) },
            { op: 'set', path: ['timeoutMs'], value: Number(value.timeoutMs || 60000) },
          ], state.revision)
          setMessage(ok ? '已保存' : '保存被拒绝')
          if (ok) setDraft(null)
        } catch (error) {
          setMessage(`保存失败：${error && error.message ? error.message : String(error)}`)
        } finally {
          setSaving(false)
        }
      }

      const row = (label, child, hint) => h('div', { style: { marginBottom: '12px' } },
        h('div', { style: { fontWeight: 600, marginBottom: '4px' } }, label),
        child,
        hint ? h('div', { style: { opacity: 0.6, fontSize: '12px', marginTop: '4px' } }, hint) : null,
      )

      const providerInput = hasCatalog
        ? h('select', {
            value: value.provider || '',
            disabled,
            style: selectStyle,
            onChange: event => selectProvider(event.target.value),
          },
          h('option', { value: '' }, '跟随主会话（不指定）'),
          ...providerOptions.map(option => h('option', { key: option.value, value: option.value }, option.label)))
        : h('input', {
            value: value.provider || '',
            disabled,
            style: controlStyle,
            placeholder: '例如 magpie；留空则跟随主会话路由',
            onChange: event => update('provider', event.target.value),
          })

      const modelInput = hasCatalog
        ? h(SearchSelect, {
            options: modelOptions.map(model => ({
              value: model.id,
              label: model.name ? `${model.name} (${model.id})` : model.id,
            })),
            value: value.model || '',
            onChange: next => update('model', next),
            placeholder: value.provider ? '请选择模型（可搜索）' : '先选择 Provider',
            disabled: disabled || !value.provider,
          })
        : h('input', {
            value: value.model || '',
            disabled,
            style: controlStyle,
            placeholder: '例如 remote-magpie/auto/glm-5.3-flash；留空则跟随主会话路由',
            onChange: event => update('model', event.target.value),
          })

      return h('div', { style: { padding: '4px 0', maxWidth: '720px' } },
        row('系统提示词',
          h('textarea', {
            rows: 8,
            value: value.systemPrompt || '',
            disabled,
            style: textAreaStyle,
            onChange: event => update('systemPrompt', event.target.value),
          }),
          '标题生成模型会收到这段话；可以写任意格式要求。'),
        row('生成时机',
          h('select', {
            value: value.automatic || 'all-prompts',
            disabled,
            style: selectStyle,
            onChange: event => update('automatic', event.target.value),
          },
          h('option', { value: 'all-prompts' }, '每条用户消息都更新'),
          h('option', { value: 'first-prompt' }, '仅首条消息生成一次'))),
        row('Provider', providerInput,
          catalog.status === 'error' ? `模型目录读取失败（${catalog.error}），可手动输入` : '从当前部署的模型目录选择；留空则跟随主会话路由'),
        row('Model', modelInput,
          hasCatalog && value.provider && modelOptions.length === 0
            ? '该 Provider 当前没有可用模型'
            : '与 Provider 成对使用；留空则跟随主会话路由'),
        h('div', { style: { display: 'flex', gap: '12px' } },
          row('maxInputBytes', h('input', {
            type: 'number', min: 1, value: value.maxInputBytes ?? 4096, disabled, style: controlStyle,
            onChange: event => update('maxInputBytes', Number(event.target.value)),
          })),
          row('maxOutputTokens', h('input', {
            type: 'number', min: 1, value: value.maxOutputTokens ?? 4096, disabled, style: controlStyle,
            onChange: event => update('maxOutputTokens', Number(event.target.value)),
          })),
          row('timeoutMs', h('input', {
            type: 'number', min: 1000, value: value.timeoutMs ?? 60000, disabled, style: controlStyle,
            onChange: event => update('timeoutMs', Number(event.target.value)),
          })),
        ),
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px', marginTop: '8px' } },
          h('button', {
            type: 'button',
            disabled,
            onClick: () => { void save() },
            style: {
              padding: '6px 16px',
              borderRadius: '6px',
              border: 'none',
              cursor: disabled ? 'default' : 'pointer',
            },
          }, saving ? '保存中…' : '保存'),
          message ? h('span', { role: 'status', style: { fontSize: '12px', opacity: 0.75 } }, message) : null,
        ),
      )
    }

    /** 插件页的行配置页：owner 直接提供 form.state / form.mutate。 */
    function RowConfigPage(props) {
      if (props.view === 'summary') return h('span', null, '自定义会话标题')
      const form = props.form
      if (!form) return h('div', { style: { padding: '12px', opacity: 0.7 } }, '配置加载中…')
      return h(ConfigFields, { state: form.state, mutate: form.mutate, ctx: props.ctx })
    }

    /** 设置页的配置页：从 configForms 服务读取同一条目的表单。 */
    function SettingsConfigPage(props) {
      const form = props.form
      if (!form) return h('div', { style: { padding: '12px', opacity: 0.7 } }, '配置加载中…')
      const state = React.useSyncExternalStore(
        listener => form.subscribe(listener),
        () => form.getSnapshot(),
      )
      return h(ConfigFields, { state, mutate: (...args) => form.mutate(...args), ctx: props.ctx })
    }

    return {
      inject: ['slots', 'configForms', 'remote', 'remote.session'],
      apply(ctx) {
        ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
          name: 'plugins.row.config',
          key: '@local/dsh-session-title-custom#session-title-custom',
          inject: () => ({ ctx }),
        }, RowConfigPage))

        const form = ctx.configForms?.get('session-title-custom')
        if (form) {
          ctx.slots.inject('settings.section', () => ctx.slots.register({
            name: 'settings.section',
            id: 'session-title-custom',
            order: 90,
            label: () => '标题生成',
            inject: () => ({ form, ctx }),
          }, SettingsConfigPage))
        }
      },
    }
  },
})
