import { useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '../../components/PageHeader'
import { apiErrorMessage } from '../../api/http'
import { importApi, SHEET_LABELS } from './import.api'
import type { ImportAnalysis, ImportCommitResult } from './import.api'

type Kind = 'onboarding' | 'vendors'

const KIND_CONFIG: Record<Kind, { title: string; description: string; sheetOrder: string[] }> = {
  onboarding: {
    title: 'Property onboarding',
    description: 'Owners, Properties, Units, and Tenants & Leases - one workbook, in that order.',
    sheetOrder: ['owners', 'properties', 'units', 'tenantsLeases'],
  },
  vendors: {
    title: 'Vendors',
    description: 'Service providers and contractors.',
    sheetOrder: ['vendors'],
  },
}

export function ImportPage() {
  const [kind, setKind] = useState<Kind>('onboarding')
  const [file, setFile] = useState<File | null>(null)
  const [analysis, setAnalysis] = useState<ImportAnalysis | null>(null)
  const [result, setResult] = useState<ImportCommitResult | null>(null)
  const [isPreviewing, setIsPreviewing] = useState(false)
  const [isConfirming, setIsConfirming] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  function reset() {
    setFile(null)
    setAnalysis(null)
    setResult(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function handleSwitchKind(nextKind: Kind) {
    setKind(nextKind)
    reset()
  }

  async function handleDownloadTemplate() {
    try {
      await (kind === 'onboarding' ? importApi.downloadOnboardingTemplate() : importApi.downloadVendorsTemplate())
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not download the template.'))
    }
  }

  async function handleFileSelected(selected: File | null) {
    setFile(selected)
    setAnalysis(null)
    setResult(null)
    if (!selected) return
    setIsPreviewing(true)
    try {
      const { data } = await (kind === 'onboarding' ? importApi.previewOnboarding(selected) : importApi.previewVendors(selected))
      setAnalysis(data)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not read this file. Make sure it is a .xlsx workbook.'))
      reset()
    } finally {
      setIsPreviewing(false)
    }
  }

  async function handleConfirm() {
    if (!file) return
    setIsConfirming(true)
    try {
      const { data } = await (kind === 'onboarding' ? importApi.confirmOnboarding(file) : importApi.confirmVendors(file))
      setResult(data)
      toast.success('Import complete.')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'The import could not be completed.'))
    } finally {
      setIsConfirming(false)
    }
  }

  function downloadErrorReport() {
    if (!analysis) return
    const lines = ['Sheet,Row,Field,Error']
    for (const key of KIND_CONFIG[kind].sheetOrder) {
      const sheet = analysis.sheets[key]
      if (!sheet) continue
      for (const row of sheet.rows) {
        for (const error of row.errors) {
          lines.push([SHEET_LABELS[key], row.rowNumber, error.field, error.message].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
        }
      }
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'import-errors.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  }

  const config = KIND_CONFIG[kind]
  const hasErrors = analysis ? config.sheetOrder.some((key) => (analysis.sheets[key]?.counts.error ?? 0) > 0) : false

  return (
    <>
      <PageHeader
        eyebrow="Settings"
        title="Data import"
        icon={Upload}
        summary="Bring existing properties, units, tenants, and vendors into RazzoProperty from an Excel workbook."
      />

      <section className="page-section">
        <div className="settings-card-actions" style={{ marginBottom: 16 }}>
          <button
            className={kind === 'onboarding' ? 'primary-button' : 'text-button'}
            onClick={() => handleSwitchKind('onboarding')}
            type="button"
          >
            Property onboarding
          </button>
          <button
            className={kind === 'vendors' ? 'primary-button' : 'text-button'}
            onClick={() => handleSwitchKind('vendors')}
            type="button"
          >
            Vendors
          </button>
        </div>

        <article className="settings-card">
          <div className="settings-card-header">
            <span className="settings-icon"><FileSpreadsheet size={20} /></span>
            <div>
              <h2>{config.title}</h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-muted, #6b7280)' }}>{config.description}</p>
            </div>
          </div>

          <ol style={{ paddingLeft: 20, lineHeight: 1.8 }}>
            <li>Download the official template below.</li>
            {kind === 'onboarding' ? (
              <li>Fill in the Owners sheet first, then Properties, then Units, then Tenants &amp; Leases - each sheet links to the one before it using a short Reference code (e.g. <code>PROP001</code>).</li>
            ) : (
              <li>Fill in one row per vendor.</li>
            )}
            <li>Save the file and upload it below.</li>
            <li>Review the preview - fix anything marked as an error, then confirm.</li>
          </ol>

          <div className="settings-card-actions">
            <button className="text-button settings-card-action" onClick={handleDownloadTemplate} type="button">
              <Download size={16} /> Download template
            </button>
          </div>

          <div style={{ marginTop: 16 }}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
            />
          </div>

          {isPreviewing ? <p>Reading your workbook…</p> : null}

          {analysis ? (
            <div style={{ marginTop: 20 }}>
              {!analysis.templateVersionRecognized ? (
                <p className="status-pill status-pending" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  <AlertTriangle size={14} /> This doesn't look like a current RazzoProperty template - matched columns by name instead. Download a fresh template if anything looks wrong below.
                </p>
              ) : null}
              {analysis.missingSheets.length ? (
                <p className="status-pill status-overdue">Missing sheet(s): {analysis.missingSheets.map((s) => SHEET_LABELS[s] || s).join(', ')}</p>
              ) : null}

              {config.sheetOrder.map((key) => {
                const sheet = analysis.sheets[key]
                if (!sheet) return null
                return (
                  <div key={key} style={{ marginTop: 16 }}>
                    <h3>{SHEET_LABELS[key]}</h3>
                    <p>
                      {sheet.counts.total} row(s): {sheet.counts.create} will be created, {sheet.counts.skip} already exist and will be skipped, {sheet.counts.error} have errors.
                    </p>
                    {sheet.counts.error > 0 ? (
                      <ul style={{ color: '#b42318' }}>
                        {sheet.rows.filter((r) => r.status === 'error').slice(0, 20).map((row) => (
                          <li key={row.rowNumber}>
                            Row {row.rowNumber}: {row.errors.map((e) => `${e.field} - ${e.message}`).join('; ')}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                )
              })}

              <div className="settings-card-actions" style={{ marginTop: 16 }}>
                <button
                  className="primary-button"
                  disabled={!analysis.ok || isConfirming}
                  onClick={handleConfirm}
                  type="button"
                >
                  {isConfirming ? 'Importing…' : 'Confirm import'}
                </button>
                {hasErrors ? (
                  <button className="text-button" onClick={downloadErrorReport} type="button">
                    Download error report
                  </button>
                ) : null}
              </div>
              {!analysis.ok ? <p>Fix the errors above and upload the file again before confirming.</p> : null}
            </div>
          ) : null}

          {result ? (
            <div style={{ marginTop: 20 }}>
              <p className="status-pill status-active" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                <CheckCircle2 size={14} /> Import complete
              </p>
              <ul>
                {Object.entries(result.created).map(([table, count]) => (
                  <li key={table}>{SHEET_LABELS[table] || table}: {count} created, {result.skipped[table] ?? 0} skipped</li>
                ))}
              </ul>
              <button className="text-button" onClick={reset} type="button">Import another file</button>
            </div>
          ) : null}
        </article>
      </section>
    </>
  )
}
