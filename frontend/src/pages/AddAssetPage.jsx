import { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, RotateCcw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import AssetFields from '../components/assets/AssetFields.jsx';
import ImageUploadField from '../components/assets/ImageUploadField.jsx';
import PageHeading from '../components/common/PageHeading.jsx';
import { createAsset, getApiErrorMessage } from '../services/api/assetApi.js';

const emptyAsset = {
  assetId: '',
  category: '',
  zone: '',
  aisle: '',
  rack: '',
  shelfBin: '',
  status: 'Available',
};

export default function AddAssetPage() {
  const navigate = useNavigate();
  const submissionLock = useRef(false);
  const [fields, setFields] = useState(emptyAsset);
  const [image, setImage] = useState(null);
  const [imageError, setImageError] = useState('');
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [status, setStatus] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const photographError =
    submitted && !image && !imageError ? 'A photograph is required.' : imageError;

  function updateImage(nextImage, error) {
    setImage(nextImage);
    setImageError(error);
    setStatus(null);
  }

  function updateField(name, value) {
    setFields((current) => ({ ...current, [name]: value }));
    setStatus(null);
  }

  function resetForm(force = false) {
    if (isSubmitting && !force) {
      return;
    }
    setFields(emptyAsset);
    setImage(null);
    setImageError('');
    setTouched({});
    setSubmitted(false);
    setStatus(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitted(true);
    setStatus(null);

    const hasErrors =
      !fields.assetId.trim() ||
      !fields.category.trim() ||
      !image ||
      Boolean(imageError);

    if (hasErrors) {
      setStatus({ type: 'error', message: 'Please correct the highlighted fields.' });
      return;
    }

    if (isSubmitting || submissionLock.current) {
      return;
    }

    submissionLock.current = true;
    setIsSubmitting(true);
    try {
      const createdAsset = await createAsset({
        ...fields,
        assetId: fields.assetId.trim(),
        category: fields.category.trim(),
        image,
      });

      if (!Number.isSafeInteger(createdAsset.id) || createdAsset.id < 1) {
        setStatus({
          type: 'error',
          message: 'The server response did not include a valid asset record. Please refresh the asset list before retrying.',
        });
        return;
      }

      resetForm(true);
      navigate(`/assets/${createdAsset.id}`, {
        state: { notice: 'Asset registered successfully.' },
      });
    } catch (requestError) {
      setStatus({ type: 'error', message: getApiErrorMessage(requestError) });
    } finally {
      submissionLock.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <PageHeading
        description="Enter the asset details and select a clear photograph."
        title="Register New Asset"
      />

      <form
        className="max-w-3xl rounded-xl border border-slate-200 bg-white shadow-sm"
        noValidate
        onSubmit={handleSubmit}
      >
        <div className="space-y-6 p-5 sm:p-7">
          <div className="rounded-lg border border-blue-100 bg-blue-50/70 px-4 py-3 text-sm text-blue-900">
            <p className="font-medium">Register an asset with the warehouse server</p>
            <p className="mt-1 text-blue-800">
              Your details and photograph are sent to the backend. The form clears only after the server confirms the registration.
            </p>
          </div>

          <AssetFields
            disabled={isSubmitting}
            onBlur={(name) => setTouched((current) => ({ ...current, [name]: true }))}
            onChange={updateField}
            submitted={submitted}
            touched={touched}
            values={fields}
          />

          <ImageUploadField
            disabled={isSubmitting}
            error={photographError}
            file={image}
            onChange={updateImage}
          />

          {status && (
            <div
              aria-live="polite"
              className={`flex items-start gap-2 rounded-lg px-4 py-3 text-sm ${
                status.type === 'error'
                  ? 'bg-rose-50 text-rose-800'
                  : 'bg-emerald-50 text-emerald-800'
              }`}
              role="status"
            >
              {status.type === 'error' ? (
                <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{status.message}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:flex-row sm:justify-end sm:px-7">
          <button
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            onClick={() => resetForm()}
            disabled={isSubmitting}
            type="button"
          >
            <RotateCcw aria-hidden="true" className="h-4 w-4" />
            Reset
          </button>
          <button
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? 'Registering…' : 'Submit'}
          </button>
        </div>
      </form>
    </>
  );
}
