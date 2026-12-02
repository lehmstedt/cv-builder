import { useEffect, useState, type ReactNode } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { CV, Entry, Profile, Section, SectionKind, Tag } from '../types'
import { SECTION_DEFAULTS, formatRange, newEntry, newSection, newTag } from '../lib/model'
import { sourceSection } from '../lib/merge'
import { AiTextField } from './AiTextField'
import { SECTION_TITLES } from '../lib/i18n'

type Update = (fn: (cv: CV) => CV, coalesceKey?: string) => void

export interface EditorTarget {
  sectionId?: string
  entryId?: string
  profile?: boolean
}

interface Props {
  cv: CV
  source: CV | null
  update: Update
  aiEnabled: boolean
  target: EditorTarget | null
}

function useDnd() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
}

function reorder<T extends { id: string }>(list: T[], e: DragEndEvent): T[] {
  if (!e.over || e.active.id === e.over.id) return list
  const from = list.findIndex((x) => x.id === e.active.id)
  const to = list.findIndex((x) => x.id === e.over!.id)
  return from < 0 || to < 0 ? list : arrayMove(list, from, to)
}

export function Editor({ cv, source, update, aiEnabled, target }: Props) {
  const sensors = useDnd()
  const [open, setOpen] = useState<Set<string>>(() => new Set(['profile']))
  const toggle = (id: string, force?: boolean) =>
    setOpen((s) => {
      const n = new Set(s)
      if (force ?? !n.has(id)) n.add(id)
      else n.delete(id)
      return n
    })

  // Clicking something in the preview opens and scrolls to it here.
  useEffect(() => {
    if (!target) return
    const ids = target.profile ? ['profile'] : [target.sectionId, target.entryId].filter(Boolean) as string[]
    setOpen((s) => new Set([...s, ...ids]))
    const el = document.getElementById(`ed-${ids[ids.length - 1]}`)
    requestAnimationFrame(() => {
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el?.classList.add('flash')
      setTimeout(() => el?.classList.remove('flash'), 900)
    })
  }, [target])

  const updSection = (id: string, fn: (s: Section) => Section, key?: string) =>
    update((cv) => ({ ...cv, sections: cv.sections.map((s) => (s.id === id ? fn(s) : s)) }), key)

  const setProfile = (k: keyof Profile, v: string) =>
    update((cv) => ({ ...cv, profile: { ...cv.profile, [k]: v } }), `profile.${k}`)

  const missingKinds = (Object.keys(SECTION_DEFAULTS) as SectionKind[]).filter(
    (k) => k === 'custom' || k === 'skills' || !cv.sections.some((s) => s.kind === k),
  )

  return (
    <div className="editor">
      <Card id="profile" title="Profile" open={open.has('profile')} onToggle={() => toggle('profile')}>
        <div className="grid2">
          <Field label="Full name" value={cv.profile.name} onChange={(v) => setProfile('name', v)} source={source?.profile.name} />
          <Field label="Location" value={cv.profile.location} onChange={(v) => setProfile('location', v)} source={source?.profile.location} />
          <Field label="Email" value={cv.profile.email} onChange={(v) => setProfile('email', v)} source={source?.profile.email} />
          <Field label="Phone" value={cv.profile.phone} onChange={(v) => setProfile('phone', v)} source={source?.profile.phone} />
          <Field label="LinkedIn URL" value={cv.profile.linkedin} onChange={(v) => setProfile('linkedin', v)} placeholder="linkedin.com/in/…" />
          <Field label="Website" value={cv.profile.website} onChange={(v) => setProfile('website', v)} source={source?.profile.website} />
        </div>
        <AiTextField
          label="Headline"
          value={cv.profile.headline}
          onChange={(v) => setProfile('headline', v)}
          context={{ kind: 'headline', label: 'CV headline (job title line under the name)' }}
          aiEnabled={aiEnabled}
          sourceValue={source?.profile.headline}
        />
      </Card>

      <div className="hint drag-hint">Drag ⠿ to reorder sections and items. Click anything in the preview to edit it.</div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={(e) => update((cv) => ({ ...cv, sections: reorder(cv.sections, e) }))}
      >
        <SortableContext items={cv.sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          {cv.sections.map((s) => (
            <SectionCard
              key={s.id}
              section={s}
              src={sourceSection(source, s.id)}
              open={open}
              toggle={toggle}
              updSection={updSection}
              remove={() => update((cv) => ({ ...cv, sections: cv.sections.filter((x) => x.id !== s.id) }))}
              aiEnabled={aiEnabled}
            />
          ))}
        </SortableContext>
      </DndContext>

      <div className="add-section">
        <select
          value=""
          onChange={(e) => {
            const kind = e.target.value as SectionKind
            if (!kind) return
            const s = { ...newSection(kind), title: SECTION_TITLES[cv.settings.language ?? 'en'][kind] }
            update((cv) => ({ ...cv, sections: [...cv.sections, s] }))
            toggle(s.id, true)
          }}
        >
          <option value="">+ Add a section…</option>
          {missingKinds.map((k) => (
            <option key={k} value={k}>
              {k === 'custom' ? 'Custom section' : SECTION_TITLES[cv.settings.language ?? 'en'][k]}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  source,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  source?: string
}) {
  return (
    <label className="field">
      <span className="field-label">
        <span>{label}</span>
        {source !== undefined && source !== value && (
          <button type="button" className="link" title={`LinkedIn: ${source || '(empty)'}`} onClick={() => onChange(source)}>
            Revert
          </button>
        )}
      </span>
      <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

function Card({
  id,
  title,
  subtitle,
  open,
  onToggle,
  children,
  handle,
  actions,
  muted,
}: {
  id: string
  title: ReactNode
  subtitle?: ReactNode
  open: boolean
  onToggle: () => void
  children: ReactNode
  handle?: ReactNode
  actions?: ReactNode
  muted?: boolean
}) {
  return (
    <div className={`card ${muted ? 'muted' : ''}`} id={`ed-${id}`}>
      <div className="card-head">
        {handle}
        <button type="button" className="card-toggle" onClick={onToggle} aria-expanded={open}>
          <span className="caret">{open ? '▾' : '▸'}</span>
          <span className="card-title">{title}</span>
          {subtitle && <span className="card-sub">{subtitle}</span>}
        </button>
        <span className="card-actions">{actions}</span>
      </div>
      {open && <div className="card-body">{children}</div>}
    </div>
  )
}

function useSortableItem(id: string) {
  const s = useSortable({ id })
  return {
    ref: s.setNodeRef,
    style: { transform: CSS.Transform.toString(s.transform), transition: s.transition, zIndex: s.isDragging ? 5 : undefined },
    handle: (
      <button type="button" className="handle" {...s.attributes} {...s.listeners} title="Drag to reorder" aria-label="Drag to reorder">
        ⠿
      </button>
    ),
  }
}

function EyeButton({ hidden, onClick }: { hidden: boolean; onClick: () => void }) {
  return (
    <button type="button" className="icon" onClick={onClick} title={hidden ? 'Show on CV' : 'Hide from CV (kept here)'}>
      {hidden ? '◌' : '◉'}
    </button>
  )
}

function SectionCard({
  section: s,
  src,
  open,
  toggle,
  updSection,
  remove,
  aiEnabled,
}: {
  section: Section
  src?: Section
  open: Set<string>
  toggle: (id: string, force?: boolean) => void
  updSection: (id: string, fn: (s: Section) => Section, key?: string) => void
  remove: () => void
  aiEnabled: boolean
}) {
  const sort = useSortableItem(s.id)
  const sensors = useDnd()
  const count = s.layout === 'entries' ? s.entries.length : s.layout === 'tags' ? s.tags.length : 0
  const setEntry = (id: string, fn: (e: Entry) => Entry, key?: string) =>
    updSection(s.id, (sec) => ({ ...sec, entries: sec.entries.map((e) => (e.id === id ? fn(e) : e)) }), key)

  return (
    <div ref={sort.ref} style={sort.style}>
      <Card
        id={s.id}
        title={s.title}
        subtitle={count ? `${count}` : undefined}
        open={open.has(s.id)}
        onToggle={() => toggle(s.id)}
        handle={sort.handle}
        muted={s.hidden}
        actions={
          <>
            <EyeButton hidden={s.hidden} onClick={() => updSection(s.id, (x) => ({ ...x, hidden: !x.hidden }))} />
            <button
              type="button"
              className="icon"
              title="Delete section"
              onClick={() => confirm(`Delete the "${s.title}" section?`) && remove()}
            >
              ✕
            </button>
          </>
        }
      >
        <label className="field">
          <span className="field-label">Heading</span>
          <input value={s.title} onChange={(e) => updSection(s.id, (x) => ({ ...x, title: e.target.value }), `${s.id}.title`)} />
        </label>

        {s.layout === 'text' && (
          <AiTextField
            label="Text"
            multiline
            value={s.text}
            onChange={(v) => updSection(s.id, (x) => ({ ...x, text: v }), `${s.id}.text`)}
            context={{ kind: s.kind, label: s.title }}
            aiEnabled={aiEnabled}
            sourceValue={src?.text}
          />
        )}

        {s.layout === 'tags' && (
          <TagsEditor
            section={s}
            withDetail={s.kind === 'languages'}
            onChange={(tags, key) => updSection(s.id, (x) => ({ ...x, tags }), key)}
          />
        )}

        {s.layout === 'entries' && (
          <>
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={(e) => updSection(s.id, (x) => ({ ...x, entries: reorder(x.entries, e) }))}
            >
              <SortableContext items={s.entries.map((e) => e.id)} strategy={verticalListSortingStrategy}>
                {s.entries.map((e) => (
                  <EntryCard
                    key={e.id}
                    entry={e}
                    kind={s.kind}
                    src={src?.entries.find((x) => x.id === e.id)}
                    open={open.has(e.id)}
                    toggle={() => toggle(e.id)}
                    set={(fn, key) => setEntry(e.id, fn, key)}
                    remove={() => updSection(s.id, (x) => ({ ...x, entries: x.entries.filter((y) => y.id !== e.id) }))}
                    aiEnabled={aiEnabled}
                  />
                ))}
              </SortableContext>
            </DndContext>
            <button
              type="button"
              className="add"
              onClick={() => {
                const e = newEntry()
                updSection(s.id, (x) => ({ ...x, entries: [e, ...x.entries] }))
                toggle(e.id, true)
              }}
            >
              + Add item
            </button>
          </>
        )}
      </Card>
    </div>
  )
}

const ENTRY_LABELS: Partial<Record<SectionKind, [string, string]>> = {
  experience: ['Job title', 'Company'],
  education: ['Degree', 'School'],
  certifications: ['Certification', 'Issued by'],
  projects: ['Project', 'Organisation'],
  volunteering: ['Role', 'Organisation'],
  publications: ['Title', 'Publisher'],
  honors: ['Title', 'Issuer'],
}

function EntryCard({
  entry: e,
  kind,
  src,
  open,
  toggle,
  set,
  remove,
  aiEnabled,
}: {
  entry: Entry
  kind: SectionKind
  src?: Entry
  open: boolean
  toggle: () => void
  set: (fn: (e: Entry) => Entry, key?: string) => void
  remove: () => void
  aiEnabled: boolean
}) {
  const sort = useSortableItem(e.id)
  const [l1, l2] = ENTRY_LABELS[kind] ?? ['Title', 'Organisation']
  const f = (k: keyof Entry) => (v: string) => set((x) => ({ ...x, [k]: v }), `${e.id}.${k}`)
  return (
    <div ref={sort.ref} style={sort.style}>
      <Card
        id={e.id}
        title={e.title || e.organization || 'New item'}
        subtitle={[e.title ? e.organization : '', formatRange(e)].filter(Boolean).join(' · ')}
        open={open}
        onToggle={toggle}
        handle={sort.handle}
        muted={e.hidden}
        actions={
          <>
            <EyeButton hidden={e.hidden} onClick={() => set((x) => ({ ...x, hidden: !x.hidden }))} />
            <button type="button" className="icon" title="Delete item" onClick={() => confirm('Delete this item?') && remove()}>
              ✕
            </button>
          </>
        }
      >
        <div className="grid2">
          <Field label={l1} value={e.title} onChange={f('title')} source={src?.title} />
          <Field label={l2} value={e.organization} onChange={f('organization')} source={src?.organization} />
          <Field label="Start" value={e.start} onChange={f('start')} placeholder="Jan 2020" source={src?.start} />
          <label className="field">
            <span className="field-label">
              <span>End</span>
              <span className="check">
                <input type="checkbox" checked={e.current} onChange={(ev) => set((x) => ({ ...x, current: ev.target.checked }))} />
                Ongoing
              </span>
            </span>
            <input value={e.current ? 'Present' : e.end} disabled={e.current} onChange={(ev) => f('end')(ev.target.value)} />
          </label>
          <Field label="Location" value={e.location} onChange={f('location')} source={src?.location} />
          <Field label="Link" value={e.url} onChange={f('url')} source={src?.url} />
        </div>
        {kind !== 'skills' && (
          <label className="check compact-toggle">
            <input type="checkbox" checked={!!e.compact} onChange={(ev) => set((x) => ({ ...x, compact: ev.target.checked }))} />
            Compact: one line under “Earlier experience”
          </label>
        )}
        <AiTextField
          label="Description"
          multiline
          value={e.description}
          onChange={f('description')}
          placeholder={'- One achievement per line\n- Start with an action verb'}
          context={{ kind, current: e.current, label: `${l1}: ${e.title} at ${e.organization}` }}
          aiEnabled={aiEnabled}
          sourceValue={src?.description}
        />
      </Card>
    </div>
  )
}

function TagsEditor({
  section,
  withDetail,
  onChange,
}: {
  section: Section
  withDetail: boolean
  onChange: (tags: Tag[], key?: string) => void
}) {
  const sensors = useDnd()
  const [draft, setDraft] = useState('')
  const tags = section.tags
  const set = (id: string, patch: Partial<Tag>, key?: string) => onChange(tags.map((t) => (t.id === id ? { ...t, ...patch } : t)), key)
  const add = () => {
    const names = draft
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (!names.length) return
    onChange([...tags, ...names.map((name) => newTag({ name }))])
    setDraft('')
  }
  return (
    <div className="tags-editor">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => onChange(reorder(tags, e))}>
        <SortableContext items={tags.map((t) => t.id)} strategy={rectSortingStrategy}>
          <div className="tags">
            {tags.map((t) => (
              <TagChip
                key={t.id}
                tag={t}
                withDetail={withDetail}
                set={(p, k) => set(t.id, p, k)}
                remove={() => onChange(tags.filter((x) => x.id !== t.id))}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <form
        className="tag-add"
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <input placeholder="Add (comma-separated)…" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button type="submit">Add</button>
      </form>
      <div className="hint">Click ◉ to hide a tag without deleting it. Fewer, more relevant tags read better.</div>
    </div>
  )
}

function TagChip({
  tag,
  withDetail,
  set,
  remove,
}: {
  tag: Tag
  withDetail: boolean
  set: (p: Partial<Tag>, key?: string) => void
  remove: () => void
}) {
  const sort = useSortableItem(tag.id)
  return (
    <div ref={sort.ref} style={sort.style} className={`tag ${tag.hidden ? 'muted' : ''}`}>
      {sort.handle}
      <input
        className="tag-name"
        value={tag.name}
        size={Math.max(4, tag.name.length)}
        onChange={(e) => set({ name: e.target.value }, `${tag.id}.name`)}
      />
      {withDetail && (
        <input
          className="tag-detail"
          value={tag.detail}
          placeholder="level"
          size={Math.max(5, tag.detail.length)}
          onChange={(e) => set({ detail: e.target.value }, `${tag.id}.detail`)}
        />
      )}
      <EyeButton hidden={tag.hidden} onClick={() => set({ hidden: !tag.hidden })} />
      <button type="button" className="icon" onClick={remove} title="Remove">
        ✕
      </button>
    </div>
  )
}
