import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, CheckCircle2, Download, X } from 'lucide-react'
import { toast } from 'sonner'
import { apiErrorMessage } from '../../api/http'
import { importApi, MODULE_SHEET_KEY, SHEET_LABELS } from './import.api'
import type { ImportAnalysis, ImportModuleKey } from './import.api'
import { MODULE_IMPORT_INFO } from './moduleImportInfo'

export function ImportModal({
  moduleKey,
  isOpen,
  contextPropertyId,
  onClose,
  onImported,
}: {
  moduleKey: ImportModuleKey
  isOpen: boolean
  contextPropertyId?: string
  onClose: () => void
  onImported: () => void
}) {
  const titleId = useId()
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [analysis, setAnalysis] = useState<ImportAnalysis | null>(null)
  const [isPreviewing, setIsPreviewing] = useState(false)
  const [isConfirming, setIsConfirming] = useState(false)
  const [mappingBusy, setMappingBusy] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen) closeButtonRef.current?.focus()
  }, [isOpen])

  if (!isOpen) return null

  const info = MODULE_IMPORT_INFO[moduleKey]

  function handleClose() {
    setFile(null)
    setAnalysis(null)
    onClose()
  }

  const sheetKey = MODULE_SHEET_KEY[moduleKey]
  const sheet = analysis?.sheets[sheetKey]

  async function handleDownloadTemplate() {
    try {
      await importApi.downloadModuleTemplate(moduleKey)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not download the template.'))
    }
  }

  async function handleFileSelected(selected: File | null) {
    setFile(selected)
    setAnalysis(null)
    if (!selected) return
    setIsPreviewing(true)
    try {
      const { data } = await importApi.previewModule(moduleKey, selected, contextPropertyId)
      setAnalysis(data)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not read this file. Make sure it is a .xlsx workbook.'))
      setFile(null)
    } finally {
      setIsPreviewing(false)
    }
  }

  async function handleConfirm() {
    if (!file) return
    setIsConfirming(true)
    try {
      const { data } = await importApi.confirmModule(moduleKey, file, contextPropertyId)
      const createdCount = Object.values(data.created).reduce((sum, n) => sum + n, 0)
      const skippedCount = Object.values(data.skipped).reduce((sum, n) => sum + n, 0)
      toast.success(`Import complete: ${createdCount} created, ${skippedCount} skipped.`)
      onImported()
      handleClose()
    } catch (error) {
      toast.error(apiErrorMessage(error, 'The import could not be completed.'))
    } finally {
      setIsConfirming(false)
    }
  }

  async function handleMapReference(entityType: 'owner' | 'property' | 'unit', refCode: string, entityId: string | number) {
    setMappingBusy(refCode)
    try {
      await importApi.mapReference(entityType, refCode, entityId)
      toast.success(`"${refCode}" is now linked - re-reading your file.`)
      if (file) await handleFileSelected(file)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not map this reference.'))
    } finally {
      setMappingBusy(null)
    }
  }

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.currentTarget === event.target) handleClose() }}>
      <section aria-labelledby={titleId} aria-modal="true" className="form-modal import-modal" role="dialog">
        <header className="form-modal-header">
          <h2 id={titleId}>{info.title}</h2>
          <button aria-label="Close" className="icon-button" onClick={handleClose} ref={closeButtonRef} title="Close" type="button">
            <X size={19} />
          </button>
        </header>

        <div className="form-modal-body">
          <p>{info.intro}</p>

          <ol style={{ paddingLeft: 20, lineHeight: 1.8, margin: '12px 0' }}>
            {info.steps.map((step) => <li key={step}>{step}</li>)}
          </ol>

          <div style={{ overflowX: 'auto', margin: '12px 0', border: '1px solid #e5e7eb', borderRadius: 8 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr>
                  {info.exampleColumns.map((col) => (
                    <th
                      key={col}
                      style={{
                        textAlign: 'left', whiteSpace: 'nowrap', padding: '8px 12px',
                        background: '#f1f3f4', borderBottom: '1px solid #e5e7eb', fontWeight: 600,
                      }}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {info.exampleRows.map((row) => (
                  <tr key={row[0]}>
                    {row.map((cell, i) => (
                      <td key={info.exampleColumns[i]} style={{ whiteSpace: 'nowrap', padding: '8px 12px', borderBottom: '1px solid #f1f3f4' }}>
                        {cell || '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <details style={{ margin: '12px 0' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>What does each column mean?</summary>
            <dl style={{ marginTop: 8 }}>
              {info.columns.map((col) => (
                <div key={col.name} style={{ marginBottom: 10 }}>
                  <dt style={{ fontWeight: 600 }}>
                    {col.name}{col.required ? ' *' : ''}
                  </dt>
                  <dd style={{ margin: '2px 0 0' }}>
                    {col.description}
                    {col.allowedValues ? <> Accepted values: {col.allowedValues.join(', ')}.</> : null}
                    {' '}Example: <code>{col.example || '(blank)'}</code>.
                  </dd>
                </div>
              ))}
            </dl>
          </details>

          <div className="settings-card-actions">
            <button className="text-button" onClick={handleDownloadTemplate} type="button">
              <Download size={16} /> Download empty template
            </button>
          </div>

          <div style={{ marginTop: 12 }}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
            />
          </div>

          {isPreviewing ? <p>Reading your file…</p> : null}

          {analysis?.oldTemplateDetected ? (
            <p className="status-pill status-overdue">
              This file was made with an older RazzoProperty template. Please download a fresh template above and copy your data into it.
            </p>
          ) : null}

          {analysis && !sheet && !analysis.oldTemplateDetected ? (
            <p className="status-pill status-overdue">
              {analysis.missingSheets.length
                ? `This file doesn't have a "${SHEET_LABELS[sheetKey]}" sheet.`
                : analysis.headerMismatch
                  ? "This file's column headers don't match the template closely enough to read. Download the template above and copy your data into it, keeping the column headers exactly as given."
                  : 'This file could not be read.'}
            </p>
          ) : null}

          {sheet ? (
            <div style={{ marginTop: 16 }}>
              {!analysis?.templateVersionRecognized ? (
                <p className="status-pill status-pending" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  <AlertTriangle size={14} /> This doesn't look like a current template - matched columns by name instead.
                </p>
              ) : null}
              <p>
                {sheet.counts.total} row(s) found: {sheet.counts.create} will be created, {sheet.counts.skip} already exist and will be skipped, {sheet.counts.error} have errors.
              </p>
              {sheet.counts.error > 0 ? (
                <ul style={{ color: '#b42318' }}>
                  {sheet.rows.filter((r) => r.status === 'error').slice(0, 20).map((row) => (
                    <li key={row.rowNumber} style={{ marginBottom: 8 }}>
                      Row {row.rowNumber}: {row.errors.map((e) => `${e.field} - ${e.message}`).join('; ')}
                      {row.unresolvedReference && row.suggestedMatches?.length ? (
                        <div style={{ marginTop: 4 }}>
                          Did you mean an existing record?{' '}
                          {row.suggestedMatches.map((match) => (
                            <button
                              key={match.id}
                              className="text-button"
                              disabled={mappingBusy === row.unresolvedReference!.refCode}
                              onClick={() => handleMapReference(row.unresolvedReference!.entityType, row.unresolvedReference!.refCode, match.id)}
                              style={{ marginRight: 6 }}
                              type="button"
                            >
                              {match.label}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>

        <footer className="form-modal-footer">
          <button className="secondary-button" onClick={handleClose} type="button">Cancel</button>
          <button
            className="primary-button"
            disabled={!analysis?.ok || isConfirming}
            onClick={handleConfirm}
            type="button"
          >
            {isConfirming ? 'Importing…' : <><CheckCircle2 size={16} /> Confirm import</>}
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  )
}
