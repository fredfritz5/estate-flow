import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Trash2, Upload } from 'lucide-react'

type Preview = { name: string; url: string; isImage: boolean }

export function ImageUploader({
  accept,
  multiple,
  name,
  required,
}: {
  accept?: string
  multiple?: boolean
  name: string
  required?: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [previews, setPreviews] = useState<Preview[]>([])

  useEffect(
    () => () => {
      previews.forEach((preview) => URL.revokeObjectURL(preview.url))
    },
    [previews],
  )

  function clearFiles() {
    previews.forEach((preview) => URL.revokeObjectURL(preview.url))
    setPreviews([])
    if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <div className="file-uploader">
      <input
        accept={accept}
        className="file-input"
        multiple={multiple}
        name={name}
        onChange={(event) => {
          const files = Array.from(event.target.files || [])
          previews.forEach((preview) => URL.revokeObjectURL(preview.url))
          setPreviews(
            files.map((file) => ({
              isImage: file.type.startsWith('image/'),
              name: file.name,
              url: URL.createObjectURL(file),
            })),
          )
        }}
        ref={inputRef}
        required={required}
        type="file"
      />
      <button className="upload-dropzone" onClick={() => inputRef.current?.click()} type="button">
        <ImagePlus size={24} />
        <span>{multiple ? 'Choose images or files' : 'Choose a file'}</span>
        <small>{accept || 'Supported documents and images'}</small>
      </button>
      {previews.length ? (
        <div className="upload-preview-list">
          {previews.map((preview) => (
            <div className="upload-preview" key={preview.url}>
              {preview.isImage ? <img alt={preview.name} src={preview.url} /> : <Upload size={20} />}
              <span>{preview.name}</span>
            </div>
          ))}
          <button aria-label="Clear selected files" className="clear-upload" onClick={clearFiles} title="Clear files" type="button">
            <Trash2 size={17} />
          </button>
        </div>
      ) : null}
    </div>
  )
}
